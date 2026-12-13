package com.pdig.core.sources

/**
 * 适配器标识的"同一族"判定。
 *
 * 历史原因同一类账单有两个 id：ok
 *   - 库里的 `source_instances.adapter_id` 用 `wechat_statement` / `alipay_statement`
 *   - 解析器返回 `wechat` / `alipay`
 *
 * 用 string 严格相等去比较，就会出现"同一个来源、同一个文件，却被要求重新选择来源"。
 * 这里只做**比较用的归一化**，不改库里已存的 id，也不改 fingerprint 的输入 ——
 * 改 id 会改掉已有指纹，那是另一件需要迁移的事。
 */
object SourceAdapters {
    fun family(adapterId: String?): String =
        when (val id = adapterId?.trim()?.lowercase().orEmpty()) {
            "wechat_statement", "wechat" -> "wechat"
            "alipay_statement", "alipay" -> "alipay"
            "ofx", "ofx_qfx", "qfx" -> "ofx_qfx"
            else -> id
        }

    fun sameFamily(
        a: String?,
        b: String?,
    ): Boolean = family(a) == family(b)
}
