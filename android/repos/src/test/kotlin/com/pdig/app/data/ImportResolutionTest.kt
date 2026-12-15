package com.pdig.app.data

import com.pdig.core.sources.Observation
import com.pdig.core.sources.ObservationDirection
import kotlin.test.*
import org.junit.jupiter.api.Test

class ImportResolutionTest {
    private val row = Observation("wechat", null, null, "2026-01-01", "音乐", "", 10.0,
        "CNY", ObservationDirection.OUT, "甲行(0427)", "支付成功", "")

    @Test fun onlyPositiveEvidenceCanSuggestPayments() {
        assertTrue(row.isPaymentEvidence())
        assertFalse(row.copy(direction = ObservationDirection.IN).isPaymentEvidence())
        assertFalse(row.copy(direction = ObservationDirection.NEUTRAL).isPaymentEvidence())
        for (status in listOf("已退款", "支付失败", "已关闭", "未知")) {
            assertFalse(row.copy(status = status).isPaymentEvidence())
        }
    }

    @Test fun unresolvedDoesNotConsumeTheRowAndWalletDoesNotBecomeDirectDebit() {
        val picks = ImportResolution(mapOf(row.paymentMethodRaw to "card"), mapOf("音乐" to "music"), "wallet")
        assertFalse(picks.copy(services = emptyMap()).includes(row))
        assertFalse(picks.copy(instruments = emptyMap()).includes(row))
        assertTrue(picks.includes(row))
        assertEquals(listOf("card|funding_source|wallet|payment", "wallet|merchant_agreement|music|payment"),
            paymentProposalKeys("card","music","wallet"))
        assertEquals(listOf("card|merchant_agreement|music|payment"), paymentProposalKeys("card","music",null))
    }
}
