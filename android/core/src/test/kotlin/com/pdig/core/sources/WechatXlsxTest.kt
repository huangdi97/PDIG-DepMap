package com.pdig.core.sources

import java.time.LocalDate
import java.time.LocalTime
import java.time.temporal.ChronoUnit
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * 微信 xlsx → 现有微信解析器。
 *
 * 真实导出有两件事必须扛住：前面的说明行，以及"时间被存成 Excel 序列号"。
 * 少了任何一条，用户的文件都会显示"解析失败"，而原因完全看不出来。
 */
class WechatXlsxTest {
    private val header =
        listOf("交易时间", "交易类型", "交易对方", "商品", "收/支", "金额(元)", "支付方式", "当前状态", "交易单号", "商户单号", "备注")

    private fun excelSerial(
        date: LocalDate,
        time: LocalTime,
    ): String {
        val days = ChronoUnit.DAYS.between(LocalDate.of(1899, 12, 30), date).toDouble()
        val fraction = (time.hour * 3600 + time.minute * 60 + time.second) / 86400.0
        return String.format("%.6f", days + fraction)
    }

    private fun inlineCell(
        column: Int,
        row: Int,
        text: String,
    ): String {
        val ref = "${'A' + column}$row"
        return """<c r="$ref" t="inlineStr"><is><t>$text</t></is></c>"""
    }

    @Test
    fun parsesExcelExportWithPreambleAndSerialDates() {
        val serial = excelSerial(LocalDate.of(2026, 1, 5), LocalTime.of(9, 30, 0))
        // A 列是 Excel 序列号（数字），其余列按表头顺序放值
        val data = listOf("", "商户消费", "某便利店", "日常购物", "支出", "23.50", "零钱", "支付成功", "WX-1", "M-1", "早餐")

        val xlsx =
            TestXlsx.build(
                shared = emptyList(),
                rows =
                    listOf(
                        """<row r="1">${inlineCell(0, 1, "微信支付账单明细")}</row>""",
                        """<row r="3">${header.indices.joinToString("") { i -> inlineCell(i, 3, header[i]) }}</row>""",
                        """<row r="4"><c r="A4"><v>$serial</v></c>${data.indices.drop(1).joinToString("") { i -> inlineCell(i, 4, data[i]) }}</row>""",
                    ),
            )

        val result = WechatParser.parse(xlsx)

        assertTrue(result.errors.isEmpty(), "不应有解析错误：${result.errors}")
        assertEquals(1, result.observations.size)
        val row = result.observations.single()
        assertEquals("2026-01-05T09:30:00+08:00", row.occurredAt)
        assertEquals("某便利店", row.merchantRaw)
        assertEquals("日常购物", row.description)
        assertEquals(23.5, row.amount, 0.001)
        assertEquals(ObservationDirection.OUT, row.direction)
        assertEquals("零钱", row.paymentMethodRaw)
        assertEquals("WX-1", row.sourceTxnId)
        assertEquals("早餐", row.note)
    }

    @Test
    fun unreadableZipFailsInsteadOfPretending() {
        val broken = byteArrayOf(0x50, 0x4B, 0x03, 0x04, 0x00, 0x00)

        val result = WechatParser.parse(broken)

        assertTrue(result.observations.isEmpty())
        assertTrue(result.errors.isNotEmpty(), "坏 zip 必须报错")
    }
}
