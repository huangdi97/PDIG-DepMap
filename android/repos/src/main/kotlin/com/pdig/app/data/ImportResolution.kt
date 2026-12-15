package com.pdig.app.data

import com.pdig.core.domain.dependencyLogicalKey
import com.pdig.core.generated.Capability
import com.pdig.core.generated.Relation
import com.pdig.core.sources.Observation
import com.pdig.core.sources.ObservationDirection

/** Session-only. Missing key = defer, null value = explicitly create, otherwise use an existing ID. */
data class ImportResolution(
    val instruments: Map<String, String?>,
    val services: Map<String, String?>,
    val walletId: String? = null,
) {
    fun includes(row: Observation): Boolean = row.isPaymentEvidence() &&
        row.paymentMethodRaw.trim() in instruments && row.merchantRaw.trim() in services
}

private val invalidLabels = setOf("", "/", "-", "--")
private val reversedStatus = Regex("退款|失败|关闭|撤销|取消|退回|refund|failed|reversed|cancel", RegexOption.IGNORE_CASE)
private val completedStatuses = setOf("支付成功", "交易成功", "已支付", "扣款成功", "转账成功", "已完成", "对方已收钱")

fun Observation.isPaymentEvidence(): Boolean {
    if (direction != ObservationDirection.OUT || !amount.isFinite() || amount == 0.0) return false
    if (paymentMethodRaw.trim() in invalidLabels || merchantRaw.trim() in invalidLabels) return false
    if (reversedStatus.containsMatchIn(status)) return false
    return when (source) {
        "wechat", "wechat_statement", "alipay", "alipay_statement" -> status.trim() in completedStatuses
        else -> true
    }
}

internal fun paymentProposalKeys(card: String, service: String, wallet: String?): List<String> =
    buildList {
        if (wallet != null) add(dependencyLogicalKey(card, Relation.FUNDING_SOURCE, wallet, Capability.PAYMENT))
        add(dependencyLogicalKey(wallet ?: card, Relation.MERCHANT_AGREEMENT, service, Capability.PAYMENT))
    }
