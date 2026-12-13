package com.pdig.core.sources

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * 支付宝账单解析：列按**表头名**定位，不用硬编码顺序。
 *
 * 这里刻意让金额列名不同（`金额（元）` 之外还有前导说明行），并让「收/支」与微信同名 ——
 * 如果实现依赖列序号或依赖"有收/支就是微信"，这些断言会立刻失败。
 */
class AlipayParserTest {
    private val csv =
        """
        支付宝交易记录明细查询
        账号:[test@example.com]
        起始日期:[2026-01-01 00:00:00]    终止日期:[2026-02-01 00:00:00]
        ---------------------------------
        交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号,商家订单号,备注
        2026-01-05 09:30:00,商户消费,某便利店,shop@example.com,日常购物,支出,¥23.50,余额宝,交易成功,ALI-1,M-1,早餐
        2026-01-06 12:00:00,转账,某朋友,friend@example.com,还款,收入,100.00,余额,交易成功,ALI-2,M-2,
        2026-01-07 08:00:00,不计收支,某平台,p@example.com,提现,不计收支,0.00,余额,交易成功,ALI-3,M-3,
        """.trimIndent()

    @Test
    fun readsRowsWithHeaderNamesInsteadOfPositions() {
        val result = AlipayParser.parse(csv.toByteArray(Charsets.UTF_8))

        assertEquals(3, result.observations.size, "三行都应解析成功：${result.errors}")
        assertTrue(result.errors.isEmpty(), "不应产生解析错误：${result.errors}")

        val first = result.observations[0]
        assertEquals("2026-01-05T09:30:00+08:00", first.occurredAt)
        assertEquals("某便利店", first.merchantRaw)
        assertEquals("日常购物", first.description)
        assertEquals(23.5, first.amount, 0.001)
        assertEquals(ObservationDirection.OUT, first.direction)
        assertEquals("余额宝", first.paymentMethodRaw)
        assertEquals("ALI-1", first.sourceTxnId)
        assertEquals("早餐", first.note)
        assertEquals("alipay", first.source)
    }

    @Test
    fun incomeIsKeptAsIncomeAndNeutralStaysNeutral() {
        val result = AlipayParser.parse(csv.toByteArray(Charsets.UTF_8))

        assertEquals(ObservationDirection.IN, result.observations[1].direction)
        assertEquals(100.0, result.observations[1].amount, 0.001)
        assertEquals(ObservationDirection.NEUTRAL, result.observations[2].direction)
    }

    @Test
    fun missingHeaderFailsLoudlyInsteadOfReturningEmpty() {
        val result = AlipayParser.parse("just,some,cells\n1,2,3".toByteArray())

        assertTrue(result.observations.isEmpty())
        assertTrue(result.errors.isNotEmpty(), "没有表头必须报错，不能静默返回空结果")
    }
}
