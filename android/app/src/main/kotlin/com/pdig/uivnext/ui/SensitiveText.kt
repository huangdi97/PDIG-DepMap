package com.pdig.uivnext.ui

/**
 * 敏感字段的显示规则：**遮蔽 ≠ 没有记录**。
 *
 * 三个函数都先认"记录缺失"，再看遮蔽开关 —— 否则会把「未记录」显示成「已遮蔽」，
 * 那等于凭空造出一个"我们知道但不说"的事实。
 */
internal fun sensitiveTail(
    last4: String?,
    masked: Boolean,
): String =
    when {
        last4.isNullOrBlank() -> "未记录"
        masked -> "••••"
        else -> last4
    }

internal fun sensitiveExpiry(
    expiry: String?,
    masked: Boolean,
): String =
    when {
        expiry.isNullOrBlank() -> "未记录"
        masked -> "有效期已遮蔽"
        else -> expiry
    }

internal fun sensitiveMoney(
    value: String?,
    masked: Boolean,
): String =
    when {
        value.isNullOrBlank() -> "未记录"
        masked -> "金额已遮蔽"
        else -> value
    }
