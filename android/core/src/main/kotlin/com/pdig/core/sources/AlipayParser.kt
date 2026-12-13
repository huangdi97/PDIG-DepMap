package com.pdig.core.sources

/** Observation / ParseResult 与本对象同包（Parsers.kt），不需要 import。 */

/**
 * 支付宝账单（CSV 导出）解析。
 *
 * 与微信列序不同，这里**按列名定位**而不是硬编码位置：
 *   交易时间 / 交易分类 / 交易对方 / 对方账号 / 商品说明 / 收/支 / 金额 /
 *   收/付款方式 / 交易状态 / 交易订单号 / 商家订单号 / 备注
 *
 * 只产出 Observation（内存），不做商户归一化、不生成依赖 —— 与微信/OFX 同一约束。
 */
object AlipayParser {
    private const val FIRST_HEADER = "交易时间"

    fun parse(raw: ByteArray): ParseResult {
        val text = decodeBillText(raw)
        val lines = text.split(Regex("\\r\\n|\\r|\\n"))
        val observations = mutableListOf<Observation>()
        val errors = mutableListOf<ParseError>()

        val headerIdx = lines.indexOfFirst { line ->
            val cells = parseCsvLine(line)
            cells.getOrNull(0)?.trim() == FIRST_HEADER &&
                cells.any { it.trim() == "收/支" } &&
                cells.any { it.trim() == "金额" }
        }
        if (headerIdx == -1) {
            return ParseResult(
                observations,
                listOf(ParseError(0, "missing column header row (交易时间/收/支/金额)")),
                "alipay",
            )
        }

        val header = parseCsvLine(lines[headerIdx]).map { it.trim() }
        fun column(name: String): Int = header.indexOf(name)

        val timeCol = 0
        val merchantCol = column("交易对方").takeIf { it >= 0 } ?: 2
        val descriptionCol = column("商品说明").takeIf { it >= 0 } ?: 4
        val directionCol = column("收/支").takeIf { it >= 0 } ?: 5
        val amountCol = column("金额").takeIf { it >= 0 } ?: 6
        val methodCol = column("收/付款方式").takeIf { it >= 0 } ?: 7
        val statusCol = column("交易状态").takeIf { it >= 0 } ?: 8
        val txnCol = column("交易订单号").takeIf { it >= 0 } ?: 9
        val merchantTxnCol = column("商家订单号").takeIf { it >= 0 } ?: 10
        val noteCol = column("备注")

        for (i in headerIdx + 1 until lines.size) {
            val line = lines[i]
            if (line.trim().isEmpty()) continue
            val cells = parseCsvLine(line)
            val occurredAt = WechatParser.parseWechatTime(cells.getOrNull(timeCol) ?: "")
            if (occurredAt == null) {
                errors.add(ParseError(i + 1, "bad transaction time: ${(cells.getOrNull(timeCol) ?: "").take(19)}"))
                continue
            }
            val amount = parseAmount(cells.getOrNull(amountCol) ?: "")
            if (amount == null) {
                errors.add(ParseError(i + 1, "bad amount: ${(cells.getOrNull(amountCol) ?: "").take(12)}"))
                continue
            }
            val direction = parseDirection(cells.getOrNull(directionCol) ?: "")
            if (direction == null) {
                errors.add(ParseError(i + 1, "bad direction: ${(cells.getOrNull(directionCol) ?: "").take(8)}"))
                continue
            }

            observations.add(
                Observation(
                    source = "alipay",
                    sourceTxnId = (cells.getOrNull(txnCol) ?: "").trim().ifEmpty { null },
                    merchantTxnId = (cells.getOrNull(merchantTxnCol) ?: "").trim().ifEmpty { null },
                    occurredAt = occurredAt,
                    merchantRaw = (cells.getOrNull(merchantCol) ?: "").trim(),
                    description = (cells.getOrNull(descriptionCol) ?: "").trim(),
                    amount = kotlin.math.abs(amount),
                    currency = "CNY",
                    direction = direction,
                    paymentMethodRaw = (cells.getOrNull(methodCol) ?: "").trim(),
                    status = (cells.getOrNull(statusCol) ?: "").trim(),
                    note = noteCol.takeIf { it >= 0 }?.let { (cells.getOrNull(it) ?: "").trim() }.orEmpty(),
                ),
            )
        }
        return ParseResult(observations, errors, "alipay")
    }

    private fun parseAmount(raw: String): Double? {
        val s = raw.trim().replace(Regex("[¥￥,\\s]"), "")
        if (s.isEmpty()) return null
        val n = s.toDoubleOrNull() ?: return null
        return if (n.isFinite()) kotlin.math.round(n * 100) / 100 else null
    }

    private fun parseDirection(raw: String): ObservationDirection? = when (raw.trim()) {
        "收入" -> ObservationDirection.IN
        "支出" -> ObservationDirection.OUT
        "不计收支", "/", "中性交易", "" -> ObservationDirection.NEUTRAL
        else -> null
    }

    /** 支付宝导出历史上是 GBK；先按 UTF-8 解，出现替换字符再回退 GBK。 */
    private fun decodeBillText(raw: ByteArray): String {
        val utf8 = String(raw, Charsets.UTF_8)
        if (!utf8.contains('\uFFFD')) return utf8
        return runCatching { String(raw, charset("GBK")) }.getOrDefault(utf8)
    }

    /** RFC4180 风格：支持引号内逗号与双引号转义。 */
    private fun parseCsvLine(line: String): List<String> {
        val out = mutableListOf<String>()
        val sb = StringBuilder()
        var inQuotes = false
        var i = 0
        while (i < line.length) {
            val c = line[i]
            when {
                inQuotes && c == '"' && i + 1 < line.length && line[i + 1] == '"' -> {
                    sb.append('"'); i++
                }
                c == '"' -> inQuotes = !inQuotes
                c == ',' && !inQuotes -> {
                    out.add(sb.toString()); sb.setLength(0)
                }
                else -> sb.append(c)
            }
            i++
        }
        out.add(sb.toString())
        return out
    }
}
