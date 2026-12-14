package com.pdig.core.sources

/**
 * 导入文件的适配器判定。
 *
 * 放在 core 而不是 UI 里，是因为"这份文件到底是谁的账单"属于可测的判定，
 * 而不是界面细节：支付宝和微信的导出都含「交易时间」「收/支」，判错顺序就会把
 * 支付宝 CSV 送进微信解析器，然后报一堆看不出原因的列错误。
 */
object AdapterDetection {
    fun detect(text: String): String =
        when {
            // 支付宝必须先判：它的表头同样含「交易时间 / 收/支」。
            text.contains("支付宝") &&
                (text.contains("交易对方") || text.contains("交易分类")) -> "alipay"
            text.contains("微信支付账单明细") ||
                (text.contains("交易时间") && text.contains("收/支")) -> "wechat"
            text.contains("OFX", ignoreCase = true) -> "ofx_qfx"
            else -> "generic_csv"
        }
}
