package com.pdig.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 预览数字必须来自载荷本身，不能"猜"。
 *
 * 两个约束：只读 `counts` 与 `schemaVersion`；解析失败要**抛错**，不能返回一个看起来正常的空摘要
 * （那会让用户在预览里看到"云端 0 个对象"，进而做出错误决定）。
 */
class WebDavPayloadSummaryTest {
    private val payload =
        """
        {"payloadKind":"graph","payloadVersion":1,"schemaVersion":4,"counts":{"nodes":3,"dependencies":5,"plans":2}}
        """.trimIndent().toByteArray(Charsets.UTF_8)

    @Test
    fun readsSchemaVersionAndCounts() {
        val summary = WebDavPayloadSummary.ofPayload(payload)

        assertEquals(4, summary.schemaVersion)
        assertEquals(3, summary.nodes)
        assertEquals(5, summary.dependencies)
        assertEquals(2, summary.plans)
        assertEquals(0, summary.count("unknown_table"))
    }

    @Test
    fun malformedPayloadFailsInsteadOfReportingZero() {
        val failure = runCatching { WebDavPayloadSummary.ofPayload("not-json".toByteArray()) }

        assertTrue("解析失败必须抛错，不得返回空摘要", failure.isFailure)
    }

    @Test
    fun nonObjectPayloadFails() {
        val failure = runCatching { WebDavPayloadSummary.ofPayload("[1,2,3]".toByteArray()) }

        assertTrue(failure.isFailure)
    }
}
