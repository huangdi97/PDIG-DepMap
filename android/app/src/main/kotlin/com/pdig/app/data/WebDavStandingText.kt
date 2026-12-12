package com.pdig.app.data

import com.pdig.core.sync.RemoteStanding
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * 把 [RemoteStanding] 讲成人话。
 *
 * 单独拎出来是因为这些话必须能被测试钉住：一句"云端没有变化"写错，用户就会以为
 * 云端现在还是他上次推的那份。这里只陈述探测到的事实，不给"同步成功/失败"的结论。
 */
object WebDavStandingText {
    fun format(standing: RemoteStanding): String =
        when (standing) {
            RemoteStanding.Absent ->
                "云端现在没有这个对象：可能从未上传，也可能被别处删了。"
            is RemoteStanding.MatchesLastUpload ->
                "云端此刻就是本机上次推送的那一版（ETag 一致）。"
            is RemoteStanding.DiffersFromRecord ->
                if (standing.everUploadedFromThisDevice) {
                    val modified =
                        standing.lastModified?.let { " · 云端修改于 ${formatInstant(it)}" }.orEmpty()
                    "云端此刻是另一版（远端 ETag ${standing.remoteEtag}$modified）。推送前会先问你，不会直接覆盖。"
                } else {
                    "云端已有对象，但不是这台设备推的（本机从未上传过）。推送会走新建/冲突判断，不会静默覆盖。"
                }
            RemoteStanding.CannotCompareWeakEtag ->
                "云端只给了弱校验（W/ 开头），无法确认是不是同一份 —— 按「判断不了」处理，不当作一致。"
        }

    private fun formatInstant(at: Instant): String =
        DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.systemDefault()).format(at)
}
