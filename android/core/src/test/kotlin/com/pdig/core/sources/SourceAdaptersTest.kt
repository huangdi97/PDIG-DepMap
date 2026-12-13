package com.pdig.core.sources

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * 来源类型必须按"族"比较，否则同一个来源会被判成不同类型。
 *
 * 这些断言直接对应真实会发生的报错：往微信来源里导入微信账单，却提示"类型不一致"。
 */
class SourceAdaptersTest {
    @Test
    fun legacyAndParserIdsShareAFamily() {
        assertTrue(SourceAdapters.sameFamily("wechat_statement", "wechat"))
        assertTrue(SourceAdapters.sameFamily("alipay_statement", "alipay"))
        assertTrue(SourceAdapters.sameFamily("ofx", "ofx_qfx"))
        assertTrue(SourceAdapters.sameFamily(" QFX ", "ofx_qfx"))
    }

    @Test
    fun differentFamiliesStayDifferent() {
        assertFalse(SourceAdapters.sameFamily("wechat", "alipay"))
        assertFalse(SourceAdapters.sameFamily("generic_csv", "wechat"))
        assertFalse(SourceAdapters.sameFamily(null, "wechat"))
    }

    @Test
    fun unknownIdsNormalizeWithoutInventingAMatch() {
        assertEquals("custom_thing", SourceAdapters.family(" Custom_Thing "))
        assertTrue(SourceAdapters.sameFamily("generic_csv", "generic_csv"))
    }
}
