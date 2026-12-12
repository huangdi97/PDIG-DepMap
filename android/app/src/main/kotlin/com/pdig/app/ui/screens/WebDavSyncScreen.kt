package com.pdig.app.ui.screens

import androidx.compose.foundation.layout.Column
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.navigation.NavController
import com.pdig.app.data.AppContainer
import com.pdig.app.data.PullResult
import com.pdig.app.data.PushResult
import com.pdig.app.data.WebDavSyncFactory
import com.pdig.app.data.SyncStatusSnapshot
import com.pdig.app.data.WebDavSyncStateStore
import com.pdig.core.sync.ConflictReason
import com.pdig.app.data.WebDavBackupClient
import com.pdig.app.data.WebDavEndpoint
import com.pdig.app.data.WebDavStandingText
import com.pdig.core.sync.RemoteStanding
import com.pdig.core.sync.RemoteStandingRules
import com.pdig.app.security.WebDavCredentialStore
import com.pdig.app.data.GraphSummary
import com.pdig.app.data.RestorePreview
import com.pdig.app.data.WebDavPayloadSummary
import com.pdig.app.data.OverwritePreview
import com.pdig.app.data.RemoteSnapshot
import com.pdig.app.ui.components.PdigScrollingPage
import com.pdig.app.ui.components.PdigTopBar
import com.pdig.app.ui.theme.PdigTokens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** 屏幕标识，供 Compose 测试定位。 */
const val WEBDAV_SYNC_SCREEN_TAG = "webdav_sync_screen"

/**
 * 我的 WebDAV：把加密备份放到**你自己**的网盘上，或从那里取回。
 *
 * 页面上写清楚三件事：只上传密文、只在你点击时发生、冲突与旧版本一律先问你。
 * 口令与 .depmap 密码是两个不同的东西——前者进系统密钥库，后者是你备份文件的口令。
 */
@Composable
fun WebDavSyncScreen(nav: NavController) {
    WebDavSyncContent(onBack = { nav.popBackStack() })
}

/**
 * 同一份内容，供 vNext 壳使用（壳里没有 NavController，只有 VAppState）。
 *
 * 刻意只保留一份 UI：给自备 WebDAV 另写第二套界面，早晚会与这份漂移。
 */
@Composable
fun WebDavSyncContent(
    onBack: () -> Unit,
    containerSource: VaultContainerSource = DefaultVaultContainerSource,
) {
    val context = LocalContext.current
    // 容器拿不到就直接置空，交给界面如实说"不可用"；绝不在这里抛异常把整页打崩。
    val container = remember { containerSource.get(context) }
    val credentials = remember { WebDavCredentialStore(context) }
    val stateStore = remember { WebDavSyncStateStore(context) }
    val scope = rememberCoroutineScope()

    // 已发生的事实，不是推测：每次操作后重新读一遍存储。
    var syncStatus by remember { mutableStateOf(stateStore.snapshot()) }

    val saved = remember { credentials.load() }
    var endpoint by remember { mutableStateOf(saved?.endpoint.orEmpty()) }
    var objectName by remember { mutableStateOf(saved?.objectName ?: "pdig.depmap") }
    var username by remember { mutableStateOf(saved?.username.orEmpty()) }
    var password by remember { mutableStateOf("") }
    var containerPassword by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var rollbackPending by remember { mutableStateOf(false) }
    var probing by remember { mutableStateOf(false) }
    var probeStatus by remember { mutableStateOf("") }
    var remoteStanding by remember { mutableStateOf<RemoteStanding?>(null) }
    var conflict by remember { mutableStateOf<PushResult.ConflictBlocked?>(null) }
    var restorePreview by remember { mutableStateOf<RestorePreview?>(null) }
    var overwritePreview by remember { mutableStateOf<OverwritePreview?>(null) }

    fun saveCredentials(): Boolean {
        if (endpoint.isBlank() || username.isBlank() || password.isBlank()) {
            status = "请先填写端点、用户名与应用密码"
            return false
        }
        credentials.save(endpoint.trim(), objectName.trim().ifBlank { "pdig.depmap" }, username.trim(), password.toCharArray())
        recordEndpointIdentity(stateStore, endpoint.trim())
        syncStatus = stateStore.snapshot()
        return true
    }

    Scaffold(topBar = { PdigTopBar("我的 WebDAV", onBack = onBack) }) { pad ->
        PdigScrollingPage(
            modifier =
                Modifier
                    .padding(pad)
                    .padding(PdigTokens.SpaceLg)
                    .testTag(WEBDAV_SYNC_SCREEN_TAG),
            verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceMd),
        ) {
            Text(
                "只上传加密后的备份文件；你自己填端点，我们自己不存任何东西。只有你点按钮时才会发生一次传输。",
                style = PdigTokens.Body,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            if (container == null) {
                Text(
                    "金库当前不可用：本机密钥可能已失效，或数据库读不出来。凭据仍可单独保存，" +
                        "但推送与取回已禁用 —— 拿不到已确认数据时不会假装同步成功。",
                    style = PdigTokens.Body,
                    color = MaterialTheme.colorScheme.error,
                )
            }

            OutlinedTextField(
                value = endpoint,
                onValueChange = { endpoint = it },
                label = { Text("端点（https://…）") },
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "WebDAV 端点，必须以 https:// 开头" },
                singleLine = true,
            )
            OutlinedTextField(
                value = objectName,
                onValueChange = { objectName = it },
                label = { Text("云端文件名") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text("用户名") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("应用专用密码（存进系统密钥库）") },
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "WebDAV 应用专用密码，保存时写入系统密钥库" },
                singleLine = true,
            )
            OutlinedTextField(
                value = containerPassword,
                onValueChange = { containerPassword = it },
                label = { Text("备份文件密码（.depmap 口令）") },
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "备份文件密码，用于加解密 .depmap，不会发送" },
                singleLine = true,
            )

            OutlinedButton(
                onClick = {
                    if (saveCredentials()) status = "凭据已保存，口令在系统密钥库中"
                },
                enabled = !busy,
            ) { Text("保存凭据") }

            Button(
                onClick = {
                    if (!saveCredentials()) return@Button
                    if (containerPassword.isBlank()) {
                        status = "请填写备份文件密码"
                        return@Button
                    }
                    val vault = container ?: return@Button
                    scope.launch {
                        busy = true
                        status = "正在推送…"
                        val result =
                            withContext(Dispatchers.IO) {
                                runCatching {
                                    WebDavSyncFactory
                                        .coordinator(context, vault, credentials.load()!!)
                                        .push(containerPassword)
                                }
                            }
                        busy = false
                        status = describePush(result)
                        syncStatus = stateStore.snapshot()
                        // 冲突时给出"以谁为准"的出口，而不是只有一句"没有上传"。
                        conflict = result.getOrNull() as? PushResult.ConflictBlocked
                    }
                },
                enabled = !busy && container != null,
            ) { Text("推送到云端") }

            Button(
                onClick = {
                    if (!saveCredentials()) return@Button
                    if (containerPassword.isBlank()) {
                        status = "请填写备份文件密码"
                        return@Button
                    }
                    val vault = container ?: return@Button
                    scope.launch {
                        busy = true
                        status = "正在取回…"
                        val result =
                            withContext(Dispatchers.IO) {
                                runCatching {
                                    WebDavSyncFactory
                                        .coordinator(context, vault, credentials.load()!!)
                                        .pull(containerPassword)
                                }
                            }
                        busy = false
                        val pull = result.getOrNull()
                        rollbackPending = pull is PullResult.RefusedRollback
                        status = describePull(result)
                        syncStatus = stateStore.snapshot()
                    }
                },
                enabled = !busy && container != null,
            ) { Text("从云端取回") }

            if (rollbackPending) {
                OutlinedButton(
                    onClick = {
                        val vault = container ?: return@OutlinedButton
                        scope.launch {
                            busy = true
                            val result =
                                withContext(Dispatchers.IO) {
                                    runCatching {
                                        WebDavSyncFactory
                                            .coordinator(context, vault, credentials.load()!!)
                                            .pull(containerPassword, acceptRollback = true)
                                    }
                                }
                            busy = false
                            rollbackPending = false
                            status = describePull(result) + "（已按你的确认恢复旧备份）"
                            syncStatus = stateStore.snapshot()
                        }
                    },
                    enabled = !busy && container != null,
                ) { Text("我确认：恢复这份旧备份") }
            }

            WebDavStatusCard(syncStatus)

            conflict?.let { blocked ->
                WebDavConflictActions(
                    conflict = blocked,
                    enabled = !busy && !probing && container != null && containerPassword.isNotBlank(),
                    onPreviewRemote = {
                        val creds = credentials.load()
                        container?.let { vault ->
                            if (creds == null) {
                                probeStatus = "先保存凭据，才能读取云端那份"
                            } else {
                                scope.launch {
                                    busy = true
                                    val loaded =
                                        withContext(Dispatchers.IO) {
                                            runCatching { loadRemoteSnapshot(creds, containerPassword) }
                                        }
                                    busy = false
                                    loaded.fold(
                                        onSuccess = { snapshot ->
                                            restorePreview =
                                                RestorePreview(
                                                    local = GraphSummary.ofLocal(vault),
                                                    remote = snapshot.summary,
                                                    remoteBytes = snapshot.bytes,
                                                )
                                        },
                                        onFailure = {
                                            probeStatus = "读不出云端那份：${it.message ?: "未知原因"}（口令不对，或它不是合法容器）"
                                        },
                                    )
                                }
                            }
                        }
                    },
                    onPreviewLocal = {
                        val creds = credentials.load()
                        container?.let { vault ->
                            if (creds == null) {
                                probeStatus = "先保存凭据，才能读取云端那份"
                            } else {
                                scope.launch {
                                    busy = true
                                    val loaded =
                                        withContext(Dispatchers.IO) {
                                            runCatching { loadRemoteSnapshot(creds, containerPassword) }
                                        }
                                    busy = false
                                    loaded.fold(
                                        onSuccess = { snapshot ->
                                            overwritePreview =
                                                OverwritePreview(
                                                    local = GraphSummary.ofLocal(vault),
                                                    remote = snapshot.summary,
                                                    remoteBytes = snapshot.bytes,
                                                )
                                        },
                                        onFailure = {
                                            probeStatus = "读不出云端那份：${it.message ?: "未知原因"}（口令不对，或它不是合法容器）"
                                        },
                                    )
                                }
                            }
                        }
                    },
                )
            }

            restorePreview?.let { preview ->
                WebDavRestorePreview(
                    preview = preview,
                    enabled = !busy && container != null,
                    onConfirm = {
                        container?.let { vault ->
                            scope.launch {
                                busy = true
                                val result =
                                    withContext(Dispatchers.IO) {
                                        runCatching {
                                            WebDavSyncFactory
                                                .coordinator(context, vault, credentials.load()!!)
                                                .pull(containerPassword)
                                        }
                                    }
                                busy = false
                                status = describePull(result)
                                syncStatus = stateStore.snapshot()
                                restorePreview = null
                                conflict = null
                            }
                        }
                    },
                    onCancel = { restorePreview = null },
                )
            }

            overwritePreview?.let { preview ->
                WebDavOverwritePreview(
                    preview = preview,
                    enabled = !busy && container != null,
                    onConfirm = {
                        container?.let { vault ->
                            scope.launch {
                                busy = true
                                val result =
                                    withContext(Dispatchers.IO) {
                                        runCatching {
                                            WebDavSyncFactory
                                                .coordinator(context, vault, credentials.load()!!)
                                                .push(containerPassword, overwriteRemote = true)
                                        }
                                    }
                                busy = false
                                status = describePush(result)
                                syncStatus = stateStore.snapshot()
                                overwritePreview = null
                                conflict = result.getOrNull() as? PushResult.ConflictBlocked
                            }
                        }
                    },
                    onCancel = { overwritePreview = null },
                )
            }

            // 只在用户点击时联网：问一次云端"此刻"是什么，与本机记录分开说。
            OutlinedButton(
                onClick = {
                    val creds = credentials.load()
                    if (creds == null) {
                        probeStatus = "先保存凭据，才能去问云端"
                        return@OutlinedButton
                    }
                    scope.launch {
                        probing = true
                        probeStatus = "正在问云端…"
                        val result =
                            withContext(Dispatchers.IO) {
                                runCatching {
                                    WebDavBackupClient(
                                        endpoint = WebDavEndpoint(creds.endpoint, creds.objectName),
                                        username = creds.username,
                                        password = String(creds.password),
                                    ).probe()
                                }
                            }
                        probing = false
                        remoteStanding =
                            result.getOrNull()?.let { probe ->
                                RemoteStandingRules.describe(stateStore.load(), probe)
                            }
                        probeStatus =
                            result.fold(
                                onSuccess = { "" },
                                onFailure = { "探测失败：" + (it.message ?: "未知原因") + "（这不代表云端没有内容）" },
                            )
                    }
                },
                enabled = !probing && !busy,
            ) { Text(if (probing) "正在问云端…" else "现在去问一次云端") }

            remoteStanding?.let { standing ->
                Text(
                    "刚刚问过云端：" + WebDavStandingText.format(standing),
                    style = PdigTokens.Body,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
            if (probeStatus.isNotEmpty()) {
                Text(probeStatus, style = PdigTokens.Body, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            if (status.isNotEmpty()) {
                Text(status, style = PdigTokens.Body)
            }
        }
    }
}

/**
 * 已确认数据的入口。默认走 [AppContainer]；测试注入失败，用来证明"拿不到就不假装能用"。
 *
 * 锁定时这一页本来就不可达（`LockGate.locked` 时整棵导航树不被组合），所以这里防的不是
 * "锁着还能操作"，而是解锁之后仍然可能发生的事：密钥条目失效、库损坏、迁移失败、首次没有密钥材料。
 */
fun interface VaultContainerSource {
    fun get(context: Context): AppContainer?
}

object DefaultVaultContainerSource : VaultContainerSource {
    override fun get(context: Context): AppContainer? = runCatching { AppContainer.get(context) }.getOrNull()
}

/**
 * 只陈述**已发生**的事实：哪台主机、上次推送/取回是什么时候、多大、摘要前缀。
 *
 * 没有记录时明说"还没有交换过"，不写"连接正常"这类无法证明的话。
 */
@Composable
private fun WebDavStatusCard(status: SyncStatusSnapshot) {
    val lines = buildList {
        status.endpointHost?.takeIf { it.isNotBlank() }?.let { host ->
            val path = status.collection?.takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty()
            add("端点：$host$path")
        }
        status.lastUpload?.let { upload ->
            add("上次推送：${formatInstant(upload.at)} · ${upload.bytes} 字节 · 密文 ${short(upload.ciphertextSha256)}")
        }
        status.lastDownload?.let { download ->
            add("上次取回：${formatInstant(download.at)} · ${download.bytes} 字节 · 密文 ${short(download.ciphertextSha256)}")
        }
        if (status.lastKnownGood.isNotEmpty()) {
            add("本机记得 ${status.lastKnownGood.size} 代成功传输的密文摘要（用于识别旧版本）")
        }
        if (!status.hasAnyTransfer) {
            add("这台设备还没有与云端交换过内容。")
        }
        if (status.hasAnyTransfer) {
            add("这是本机记录，不代表云端现在就是你上次推的那份 —— 云端可能已被别的设备改过。")
        }
    }
    if (lines.isEmpty()) return

    Text("同步状态（本机记录）", style = PdigTokens.Title, color = MaterialTheme.colorScheme.onSurface)
    lines.forEach { line ->
        Text(line, style = PdigTokens.Body, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

private fun short(digest: String): String = if (digest.length <= 8) digest else digest.take(8) + "…"

private fun formatInstant(at: java.time.Instant): String =
    if (at == java.time.Instant.EPOCH) {
        "时间未记录"
    } else {
        java.time.format.DateTimeFormatter
            .ofPattern("yyyy-MM-dd HH:mm")
            .withZone(java.time.ZoneId.systemDefault())
            .format(at)
    }

/** 只记 host 与 collection；完整 URL 里可能带凭据路径，不落地。 */
private fun recordEndpointIdentity(
    store: WebDavSyncStateStore,
    endpoint: String,
) {
    runCatching {
        val uri = java.net.URI(endpoint)
        store.recordEndpoint(
            host = uri.host.orEmpty(),
            collection = uri.path.orEmpty(),
        )
    }
}

private fun describePush(result: Result<PushResult>): String =
    result.fold(
        onSuccess = { push ->
            when (push) {
                is PushResult.Uploaded -> "已上传（${if (push.created) "新建" else "覆盖"}），云端已更新"
                is PushResult.ConflictBlocked -> "云端已有别的版本，本次**没有上传**。请先在另一端确认，再决定是否覆盖。"
                is PushResult.Failed -> "上传失败：${push.reason}"
            }
        },
        onFailure = { "上传失败：${it.message.orEmpty()}" },
    )

private fun describePull(result: Result<PullResult>): String =
    result.fold(
        onSuccess = { pull ->
            when (pull) {
                is PullResult.Restored -> "已恢复 ${pull.rows} 行"
                is PullResult.RefusedRollback -> "云端是更旧的版本，已拒绝恢复（疑似回滚或被替换）"
                PullResult.NoNewContent -> "云端就是本机上次推送的那份，没有新内容"
                is PullResult.Failed -> "取回失败：${pull.reason}"
            }
        },
        onFailure = { "取回失败：${it.message.orEmpty()}" },
    )

/**
 * 冲突处置：给用户两条**明确的出口**，而不是只有一句"没有上传"。
 *
 * - 以云端为准：取回并覆盖本机（走 `pull`，仍受回滚检测保护）
 * - 用本机替换云端：两步确认，且仍以"刚才看到的远端版本"为条件
 *
 * 弱校验（`W/`）根本不给替换按钮：不能做强比较就没有安全的覆盖条件。
 */
@Composable
fun WebDavConflictActions(
    conflict: PushResult.ConflictBlocked,
    enabled: Boolean,
    onPreviewRemote: () -> Unit,
    onPreviewLocal: () -> Unit,
) {
    val canReplaceRemote = conflict.reason != ConflictReason.REMOTE_ETAG_NOT_STRONG

    // 自己拥有布局：作为可复用区块，不能把多个子节点平铺到调用方作用域里（那会互相重叠）。
    Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceSm)) {
        Text(
            "云端与本机不是同一版，本次没有上传",
            style = PdigTokens.Title,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Text(
            when (conflict.reason) {
                ConflictReason.REMOTE_EXISTS_WITHOUT_LOCAL_RECORD ->
                    "云端已有对象，而这台设备没有推送记录 —— 可能是另一台设备传的。"
                ConflictReason.ETAG_MISMATCH ->
                    "云端在上次推送之后被改过。"
                ConflictReason.REMOTE_ETAG_NOT_STRONG ->
                    "云端只给了弱校验，无法确认是不是同一份。"
                null -> "云端与本机记录不一致。"
            },
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        // 两个方向都先看后果，再决定 —— 覆盖云端同样会毁掉别处的内容。
        Button(onClick = onPreviewRemote, enabled = enabled) {
            Text("先看云端那份，再决定要不要取回")
        }

        if (canReplaceRemote) {
            OutlinedButton(onClick = onPreviewLocal, enabled = enabled) {
                Text("用本机内容替换云端")
            }
        } else {
            Text(
                "这个版本不能安全替换：弱校验无法作为覆盖条件。请在云端处理掉该对象，或改在另一台设备上操作。",
                style = PdigTokens.Body,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

/**
 * 「以云端为准」的后果预览：**先看清要拿什么替换本机，再决定**。
 *
 * 只给规模（对象 / 依赖 / 计划数 + schema 版本），不给具体条目；
 * 确认按钮写的是"替换本机"，不是含糊的"确定"。
 */
@Composable
fun WebDavRestorePreview(
    preview: RestorePreview,
    enabled: Boolean,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceSm)) {
        Text(
            "取回会用云端那份替换本机库",
            style = PdigTokens.Title,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Text(
            "云端那份：${preview.remote.nodes} 个对象 · ${preview.remote.dependencies} 条依赖 · " +
                "${preview.remote.plans} 个计划（schema v${preview.remote.schemaVersion}，${preview.remoteBytes} 字节）",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "本机现在：${preview.local.nodes} 个对象 · ${preview.local.dependencies} 条依赖 · " +
                "${preview.local.plans} 个计划（schema v${preview.local.schemaVersion}）",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "确认后本机库会被这份备份整份替换；本机独有的内容不会自动合并。",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.error,
        )
        Button(onClick = onConfirm, enabled = enabled) {
            Text("确认：用云端那份替换本机")
        }
        OutlinedButton(onClick = onCancel, enabled = enabled) { Text("取消") }
    }
}

/**
 * 「用本机替换云端」的后果预览：**先看清会覆盖掉什么**。
 *
 * 覆盖是双向里更危险的一侧（毁掉的是别处的那份），所以同样先给规模对照，
 * 确认按钮写明"覆盖云端"，并提醒条件仍然基于刚才看到的版本。
 */
@Composable
fun WebDavOverwritePreview(
    preview: OverwritePreview,
    enabled: Boolean,
    onConfirm: () -> Unit,
    onCancel: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(PdigTokens.SpaceSm)) {
        Text(
            "这会用本机内容覆盖云端",
            style = PdigTokens.Title,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Text(
            "云端那份（将被覆盖）：${preview.remote.nodes} 个对象 · ${preview.remote.dependencies} 条依赖 · " +
                "${preview.remote.plans} 个计划（schema v${preview.remote.schemaVersion}，${preview.remoteBytes} 字节）",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "本机会写上去的：${preview.local.nodes} 个对象 · ${preview.local.dependencies} 条依赖 · " +
                "${preview.local.plans} 个计划（schema v${preview.local.schemaVersion}）",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "覆盖后云端那份就不在了；仍以刚才看到的版本为条件，期间若被别的设备改过会再次失败。",
            style = PdigTokens.Body,
            color = MaterialTheme.colorScheme.error,
        )
        Button(onClick = onConfirm, enabled = enabled) {
            Text("确认：用本机覆盖云端")
        }
        OutlinedButton(onClick = onCancel, enabled = enabled) { Text("取消") }
    }
}

/** 两个方向的预览共用同一次"下载 + 解密 + 读规模"。 */
private suspend fun loadRemoteSnapshot(
    creds: WebDavCredentialStore.Credentials,
    containerPassword: String,
): RemoteSnapshot {
    val ciphertext =
        WebDavBackupClient(
            endpoint = WebDavEndpoint(creds.endpoint, creds.objectName),
            username = creds.username,
            password = String(creds.password),
        ).download().bytes
    return RemoteSnapshot(
        summary = WebDavPayloadSummary.ofCiphertext(ciphertext, containerPassword),
        bytes = ciphertext.size,
    )
}
