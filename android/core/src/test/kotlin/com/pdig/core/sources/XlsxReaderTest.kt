package com.pdig.core.sources

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * xlsx 读取：只要"单元格网格"，不要样式/公式。
 *
 * 测试里用 ZipOutputStream **现场生成** 一个最小 xlsx（sharedStrings + sheet1），
 * 不往仓库塞二进制样本 —— 样本过期比实现漂移更难发现。
 */
class XlsxReaderTest {
    @Test
    fun readsSharedStringsAndInlineStrings() {
        val xlsx = TestXlsx.build(
            shared = listOf("交易时间", "交易对方", "某商户", "收/支", "支出"),
            rows =
                listOf(
                    """<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>名称</t></is></c></row>""",
                    """<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2" t="s"><v>4</v></c></row>""",
                ),
        )

        val rows = XlsxReader.readRows(xlsx)

        assertEquals(2, rows.size)
        assertEquals(listOf("交易时间", "名称"), rows[0])
        // 第 2 行 B 列为空 → 用空串补齐，C 列才不会串位
        assertEquals(listOf("某商户", "", "支出"), rows[1])
    }

    @Test
    fun detectsZipMagicAndConvertsToCsvWithQuoting() {
        val xlsx = TestXlsx.build(shared = listOf("a,b", "c\"d"), rows = listOf("""<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>"""))

        assertTrue(XlsxReader.looksLikeXlsx(xlsx))
        assertEquals("\"a,b\",\"c\"\"d\"", XlsxReader.toCsv(XlsxReader.readRows(xlsx)))
    }

    @Test
    fun plainCsvIsNotMistakenForXlsx() {
        assertTrue(!XlsxReader.looksLikeXlsx("交易时间,金额\n2026-01-01,1".toByteArray()))
    }
}

/** 现场生成最小 xlsx 的测试工具。 */
internal object TestXlsx {
    fun build(
        shared: List<String>,
        rows: List<String>,
    ): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        java.util.zip.ZipOutputStream(out).use { zip ->
            zip.putNextEntry(java.util.zip.ZipEntry("xl/sharedStrings.xml"))
            val si = shared.joinToString("") { "<si><t>${escape(it)}</t></si>" }
            zip.write(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?><sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">$si</sst>"
                    .toByteArray(Charsets.UTF_8),
            )
            zip.closeEntry()

            zip.putNextEntry(java.util.zip.ZipEntry("xl/worksheets/sheet1.xml"))
            zip.write(
                ("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet><sheetData>" +
                    rows.joinToString("") + "</sheetData></worksheet>").toByteArray(Charsets.UTF_8),
            )
            zip.closeEntry()
        }
        return out.toByteArray()
    }

    private fun escape(text: String): String =
        text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
}
