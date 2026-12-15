package com.pdig.uivnext.ui

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.os.Build
import android.provider.MediaStore
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import com.pdig.app.MainActivity
import com.pdig.app.data.*
import com.pdig.uivnext.production.*
import java.security.KeyStore
import java.time.*
import java.time.format.DateTimeFormatter
import javax.crypto.*
import javax.crypto.spec.GCMParameterSpec

internal fun reminderDays(repo: InventoryLabRepository, rows: List<LabRow>, today: LocalDate): List<LocalDate> {
    val end = today.plusYears(1)
    return buildList {
        addAll(repo.maintenanceDates(today,end))
        rows.filterNot { it.trash }.forEach { row ->
            listOf("trial","expires","next").mapNotNull { row.values[it] }.forEach { add(LocalDate.parse(it)) }
            addAll(row.dates(today,end))
        }
    }.filter { it in today..end }.distinct().sorted()
}

/** The receiver can read only an encrypted set of anonymous days. Never opens the user database. */
internal class LabAlarms(private val context: Context) {
    private val prefs = context.getSharedPreferences("inventory_schedule",Context.MODE_PRIVATE)
    private val manager = context.getSystemService(AlarmManager::class.java)
    private val notices = context.getSystemService(NotificationManager::class.java)
    private val intent = PendingIntent.getBroadcast(context,77,Intent(context,InventoryReceiver::class.java),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    private val channel = "inventory_dates"
    private fun key(): java.security.Key {
        val alias = "inventory.reminders.v1"
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return store.getKey(alias,null) ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes("GCM").setEncryptionPaddings("NoPadding").build())
            generateKey()
        }
    }
    val enabled get() = prefs.contains("days")
    fun allowed() = notices.areNotificationsEnabled() &&
        notices.getNotificationChannel(channel)?.importance != NotificationManager.IMPORTANCE_NONE

    fun save(days: List<LocalDate>) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key())
        val bytes = cipher.iv + cipher.doFinal(days.joinToString(",").toByteArray())
        check(prefs.edit().putString("days",Base64.encodeToString(bytes,Base64.NO_WRAP)).remove("failed").commit())
        dispatch()
    }
    fun stop() {
        manager.cancel(intent)
        notices.cancel(77)
        check(prefs.edit().clear().commit())
        KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry("inventory.reminders.v1")
    }
    fun dispatch() {
        val packed = prefs.getString("days",null) ?: return
        val bytes = Base64.decode(packed,Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes,0,12))
        val days = cipher.doFinal(bytes,12,bytes.size-12).decodeToString()
            .split(",").filter(String::isNotEmpty).map(LocalDate::parse)
        val now = ZonedDateTime.now()
        val today = now.toLocalDate()
        notices.createNotificationChannel(NotificationChannel(channel,"号卡日程",NotificationManager.IMPORTANCE_DEFAULT))
        manager.cancel(intent)
        val next = days.map { it.atTime(9,0).atZone(now.zone) }.firstOrNull { it > now }
        if (next != null) manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.toInstant().toEpochMilli(),intent)
        if (today !in days || now.hour < 9 || !allowed() || prefs.getString("last",null) == today.toString()) return
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) return
        val open = PendingIntent.getActivity(context,78,Intent(context,MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE)
        notices.notify(77,Notification.Builder(context,channel).setSmallIcon(com.pdig.app.R.drawable.ic_launcher)
            .setVisibility(Notification.VISIBILITY_SECRET).setAutoCancel(true).setContentIntent(open)
            .setContentTitle("个人维护提醒").setContentText("今天有待核对的日程，请解锁查看。").build())
        prefs.edit().putString("last",today.toString()).apply()
    }
}

class InventoryReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val result = goAsync()
        Thread {
            try {
                val alarms = LabAlarms(context.applicationContext)
                runCatching { alarms.dispatch() }.onFailure {
                    context.getSharedPreferences("inventory_schedule",Context.MODE_PRIVATE)
                        .edit().putBoolean("failed",true).apply()
                }
            } finally { result.finish() }
        }.start()
    }
}

@Composable
internal fun ReminderPanel(days: List<LocalDate>) {
    val context = LocalContext.current
    val alarms = remember { LabAlarms(context.applicationContext) }
    var enabled by remember { mutableStateOf(alarms.enabled) }
    var status by remember { mutableStateOf("") }
    fun switch(on: Boolean) {
        runCatching {
            if (on) alarms.save(days) else alarms.stop()
            enabled = alarms.enabled
            status = if (on) "已按本地时间安排提醒" else "已取消提醒"
        }.onFailure { status = "提醒设置失败，请检查系统权限后重试" }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        if (it) switch(true) else status = "未授权通知，仍可在应用内核对。"
    }
    Text("未来一年 · "+days.size+" 个日期",style = MaterialTheme.typography.titleMedium)
    Text("每天上午 9 点左右合并提醒，系统节电可能延迟。打开应用会更新未来一年的日程，按间隔保号的计划在确认完成后顺延。通知隐藏对象与金额。")
    if (context.getSharedPreferences("inventory_schedule",0).getBoolean("failed",false)) Text("提醒同步失败，关闭后重新开启以重试。")
    if (enabled && !alarms.allowed()) Text("系统已关闭通知，请在系统设置中开启。")
    Button({
        if (!enabled && Build.VERSION.SDK_INT >= 33) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        else switch(!enabled)
    }) { Text(if (enabled) "关闭后台提醒" else "开启后台提醒") }
    val stamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'",java.util.Locale.ROOT).withZone(ZoneOffset.UTC)
    fun output(uri: android.net.Uri) {
        val content = labCalendar(days,stamp.format(Instant.now()))
        checkNotNull(context.contentResolver.openOutputStream(uri,"wt")).use { it.write(content.toByteArray()) }
    }
    val launch = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/calendar")) { uri ->
        if (uri != null) status = runCatching { output(uri); "已导出日历" }.getOrDefault("导出失败")
    }
    Text("日历文件可被其他应用读取。每个日期只写一条“个人维护提醒”，不含详情。")
    OutlinedButton({
        if (Build.VERSION.SDK_INT < 29) launch.launch("PDIG.ics")
        else status = runCatching {
            val resolver = context.contentResolver
            val uri = checkNotNull(resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME,"PDIG-"+System.currentTimeMillis()+".ics")
                put(MediaStore.MediaColumns.MIME_TYPE,"text/calendar")
                put(MediaStore.MediaColumns.IS_PENDING,1)
            }))
            try {
                output(uri)
                check(resolver.update(uri,ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING,0) },null,null) == 1)
            } catch (e: Exception) { resolver.delete(uri,null,null); throw e }
            "已导出到下载目录"
        }.getOrDefault("导出失败，请检查可用空间")
    },enabled = days.isNotEmpty()) { Text("确认导出匿名日历 .ics") }
    Text(status)
    days.forEach { Text(it.toString()) }
}
