package com.pdig.core.sources

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * 支付宝 xlsx：判定 + 解析的完整链路。
 *
 * 这条用例存在的理由：xlsx 里的金额列叫「金额（元）」，如果解析器只认全等「金额」，
 * 文件就会被判成"没有表头"，而用户看到的是"解析失败"。判定与解析必须都能容忍这一变体。
 */
class AlipayXlsxTest {
    private fun cell(
        column: Int,
        row: Int,
        text: String,
    ): String = """<c r="${'A' + column}$row" t="inlineStr"><is><t>$text</t></is></c>"""

    @Test
    fun xlsxWithYuanUnitColumnIsDetectedAndParsed() {
        val header = listOf("交易时间", "交易分类", "交易对方", "对方账号", "商品说明", "收/支", "金额（元）", "收/付款方式", "交易状态", "交易订单号", "商家订单号", "备注")
        val data = listOf("2026-01-05 09:30:00", "商户消费", "某便利店", "", "日常购物", "支出", "23.50", "余额宝", "交易成功", "ALI-9", "M-9", "早餐")

        val xlsx =
            TestXlsx.build(
                shared = emptyList(),
                rows =
                    listOf(
                        """<row r="1">${cell(0, 1, "支付宝交易记录明细查询")}</row>""",
                        """<row r="3">${header.indices.joinToString("") { i -> cell(i, 3, header[i]) }}</row>""",
                        """<row r="4">${data.indices.joinToString("") { i -> cell(i, 4, data[i]) }}</row>""",
                    ),
            )

        val csv = XlsxReader.toCsv(XlsxReader.readRows(xlsx))
        assertEquals("alipay", AdapterDetection.detect(csv), "含支付宝列名时不得判成微信")

        val result = AlipayParser.parse(csv.toByteArray(Charsets.UTF_8))
        assertTrue(result.errors.isEmpty(), "不应有解析错误：${result.errors}")
        assertEquals(1, result.observations.size)

        val row = result.observations.single()
        assertEquals("2026-01-05T09:30:00+08:00", row.occurredAt)
        assertEquals("某便利店", row.merchantRaw)
        assertEquals(23.5, row.amount, 0.001)
        assertEquals(ObservationDirection.OUT, row.direction)
        assertEquals("余额宝", row.paymentMethodRaw)
        assertEquals("ALI-9", row.sourceTxnId)
    }
}
