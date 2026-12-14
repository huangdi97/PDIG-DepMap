package com.pdig.core.sources

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

/**
 * 判定顺序本身就是行为：支付宝和微信都含「交易时间」「收/支」。
 *
 * 这里用**真实导出里会出现的那几行**做输入，而不是构造理想化样本 ——
 * 判定逻辑一旦顺序反过来，第一条就会失败。
 */
class AdapterDetectionTest {
    @Test
    fun alipayWinsOverWechatForItsOwnStatements() {
        val alipay =
            """
            支付宝交易记录明细查询
            交易时间,交易分类,交易对方,商品说明,收/支,金额（元）,收/付款方式,交易状态
            2026-01-05 09:30:00,商户消费,某店,购物,支出,23.50,余额宝,交易成功
            """.trimIndent()

        assertEquals("alipay", AdapterDetection.detect(alipay))
    }

    @Test
    fun wechatStatementStaysWechat() {
        val wechat =
            """
            微信支付账单明细
            交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式
            2026-01-05 09:30:00,商户消费,某店,购物,支出,23.50,零钱
            """.trimIndent()

        assertEquals("wechat", AdapterDetection.detect(wechat))
    }

    @Test
    fun ofxAndUnknownFilesAreClassified() {
        assertEquals("ofx_qfx", AdapterDetection.detect("OFXHEADER:100\nDATA:OFXSGML"))
        assertEquals("generic_csv", AdapterDetection.detect("日期,金额\n2026-01-01,1"))
    }
}
