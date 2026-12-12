package com.pdig.app.data

import com.pdig.core.crypto.DepmapContainer
import com.pdig.core.json.Json
import com.pdig.core.json.JsonParser
import com.pdig.core.schema.LATEST_SCHEMA_VERSION

/**
 * 一份 `.depmap` 里**可核对**的规模信息：schema 版本与每张表的行数。
 *
 * 刻意只给数量，不给任何具体条目 —— 预览的目的是让用户判断"要不要拿它替换本机"，
 * 不是把别人的数据摊开在屏幕上。
 */
data class GraphSummary(
    val schemaVersion: Int,
    val counts: Map<String, Int>,
) {
    fun count(table: String): Int = counts[table] ?: 0

    val nodes: Int get() = count("nodes")
    val dependencies: Int get() = count("dependencies")
    val plans: Int get() = count("plans")

    companion object {
        fun ofLocal(container: AppContainer): GraphSummary =
            GraphSummary(
                schemaVersion = LATEST_SCHEMA_VERSION,
                counts =
                    mapOf(
                        "nodes" to container.nodes(includeArchived = true).size,
                        "dependencies" to container.dependencies().size,
                        "plans" to container.plans().size,
                    ),
            )
    }
}

object WebDavPayloadSummary {
    /** 用备份文件口令解开云端密文，再读出规模信息；口令不对或不是合法容器都会抛异常。 */
    fun ofCiphertext(
        ciphertext: ByteArray,
        password: String,
    ): GraphSummary =
        ofPayload(DepmapContainer.openContainer(String(ciphertext, Charsets.UTF_8), password))

    fun ofPayload(payload: ByteArray): GraphSummary {
        val root = JsonParser.parse(String(payload, Charsets.UTF_8))
        if (root !is Json.Obj) throw IllegalArgumentException("载荷不是 JSON 对象")

        val schemaVersion = (root["schemaVersion"] as? Json.Num)?.asLong()?.toInt() ?: 0
        val countsObj = root["counts"] as? Json.Obj ?: Json.Obj(emptyList())
        val counts =
            countsObj.fields.mapNotNull { (table, value) ->
                (value as? Json.Num)?.let { table to it.asLong().toInt() }
            }.toMap()

        return GraphSummary(schemaVersion = schemaVersion, counts = counts)
    }
}

/** 「以云端为准」之前给用户看的对照：本地现状 vs 云端那份的规模。 */
data class RestorePreview(
    val local: GraphSummary,
    val remote: GraphSummary,
    val remoteBytes: Int,
)

// 「用本机替换云端」之前给用户看的对照：将被覆盖的云端那份 vs 本机这份。
data class OverwritePreview(
    val local: GraphSummary,
    val remote: GraphSummary,
    val remoteBytes: Int,
)

// 一次远端快照：规模 + 字节数。两个方向的预览共用同一次读取。
data class RemoteSnapshot(
    val summary: GraphSummary,
    val bytes: Int,
)
