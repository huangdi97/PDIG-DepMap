package com.pdig.core.sources

import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream

/**
 * 最小 xlsx 读取：只做"把第一张表读成字符串网格"。
 *
 * 为什么自己写：微信/Alipay 的导出是 xlsx，而引入完整 POI 会让 APK 与依赖面都变大；
 * 我们只需要单元格文本，不需要样式、公式、批注。
 *
 * 支持的单元格类型：
 *   - `t="s"` 共享字符串（`xl/sharedStrings.xml`）
 *   - `t="inlineStr"` 内联字符串
 *   - 数字 / 布尔 / 空（数字原样返回，日期序列号由调用方决定是否转换）
 *
 * 不支持：合并单元格展开、富文本格式、多表选择、公式计算 —— 遇到就按"看到什么返回什么"处理。
 */
object XlsxReader {
    private const val SHARED = "xl/sharedStrings.xml"
    private const val SHEET_PREFIX = "xl/worksheets/sheet"

    fun readRows(bytes: ByteArray): List<List<String>> {
        var shared: List<String> = emptyList()
        var sheetXml: String? = null
        var fallbackSheetXml: String? = null

        ZipInputStream(ByteArrayInputStream(bytes)).use { zip ->
            var entry = zip.nextEntry
            while (entry != null) {
                val name = entry.name
                if (!entry.isDirectory && (name == SHARED || name.startsWith(SHEET_PREFIX))) {
                    val text = zip.readBytes().toString(Charsets.UTF_8)
                    when {
                        name == SHARED -> shared = parseSharedStrings(text)
                        name == "xl/worksheets/sheet1.xml" -> sheetXml = text
                        fallbackSheetXml == null -> fallbackSheetXml = text
                    }
                }
                zip.closeEntry()
                entry = zip.nextEntry
            }
        }

        val xml = sheetXml ?: fallbackSheetXml ?: return emptyList()
        return parseSheet(xml, shared)
    }

    fun looksLikeXlsx(bytes: ByteArray): Boolean =
        bytes.size >= 4 &&
            bytes[0] == 'P'.code.toByte() &&
            bytes[1] == 'K'.code.toByte() &&
            bytes[2] == 3.toByte() &&
            bytes[3] == 4.toByte()

    private fun parseSharedStrings(xml: String): List<String> =
        Regex("<si\\b[^>]*>(.*?)</si>", RegexOption.DOT_MATCHES_ALL)
            .findAll(xml)
            .map { match -> joinedText(match.groupValues[1]) }
            .toList()

    /** `<si>` / `<is>` 里可能是多个 `<t>`（富文本 run），需要拼接。 */
    private fun joinedText(fragment: String): String =
        Regex("<t\\b[^>]*>(.*?)</t>", RegexOption.DOT_MATCHES_ALL)
            .findAll(fragment)
            .joinToString("") { unescape(it.groupValues[1]) }

    private fun parseSheet(
        xml: String,
        shared: List<String>,
    ): List<List<String>> {
        val rows = mutableListOf<List<String>>()
        val rowMatches = Regex("<row\\b[^>]*>(.*?)</row>", RegexOption.DOT_MATCHES_ALL).findAll(xml)
        for (rowMatch in rowMatches) {
            val cells = mutableListOf<String>()
            val cellMatches = Regex("<c\\b([^>]*)>(.*?)</c>", RegexOption.DOT_MATCHES_ALL).findAll(rowMatch.groupValues[1])
            for (cell in cellMatches) {
                val attrs = cell.groupValues[1]
                val inner = cell.groupValues[2]
                val type = Regex("t=\"([^\"]*)\"").find(attrs)?.groupValues?.get(1)
                val columnIndex = columnIndexOf(attrs)
                val value =
                    when (type) {
                        "s" -> {
                            val idx = Regex("<v>(.*?)</v>", RegexOption.DOT_MATCHES_ALL)
                                .find(inner)?.groupValues?.get(1)?.trim()?.toIntOrNull()
                            idx?.let { shared.getOrNull(it) }.orEmpty()
                        }
                        "inlineStr" -> joinedText(inner)
                        else -> Regex("<v>(.*?)</v>", RegexOption.DOT_MATCHES_ALL)
                            .find(inner)?.groupValues?.get(1)?.let { unescape(it) }.orEmpty()
                    }
                while (cells.size < columnIndex) cells.add("")
                cells.add(value)
            }
            rows.add(cells)
        }
        return rows
    }

    /** `r="C7"` → 2（0 基）。缺省按顺序追加。 */
    private fun columnIndexOf(attrs: String): Int {
        val ref = Regex("r=\"([A-Z]+)\\d+\"").find(attrs)?.groupValues?.get(1) ?: return Int.MAX_VALUE
        var index = 0
        for (ch in ref) index = index * 26 + (ch - 'A' + 1)
        return index - 1
    }

    private fun unescape(raw: String): String =
        raw.replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&apos;", "'")
            .replace("&amp;", "&")

    /** 网格 → CSV 文本（RFC4180 引号规则），交给现有解析器复用。 */
    fun toCsv(rows: List<List<String>>): String =
        rows.joinToString("\n") { row ->
            row.joinToString(",") { cell ->
                if (cell.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
                    "\"" + cell.replace("\"", "\"\"") + "\""
                } else {
                    cell
                }
            }
        }
}

/**
 * Excel 日期序列号 → `yyyy-MM-dd HH:mm:ss`（本地时间语义，不做时区换算）。
 *
 * 只接受 20000–60000 之间（约 1954–2064）的值：超出范围的多半是金额或编号，
 * 把它当日期会伪造出一个"看起来合法"的时间。
 */
fun excelSerialToText(value: String): String? {
    val serial = value.trim().toDoubleOrNull() ?: return null
    if (serial < 20000.0 || serial > 60000.0) return null
    val wholeDays = serial.toLong()
    // 四舍五入而不是截断：0.395833 天截断会得到 09:29:59。
    val secondsOfDay = kotlin.math.round((serial - wholeDays) * 86400).toLong().coerceIn(0, 86399)
    val date = java.time.LocalDate.of(1899, 12, 30).plusDays(wholeDays)
    val time = java.time.LocalTime.ofSecondOfDay(secondsOfDay)
    return String.format(
        "%04d-%02d-%02d %02d:%02d:%02d",
        date.year,
        date.monthValue,
        date.dayOfMonth,
        time.hour,
        time.minute,
        time.second,
    )
}
