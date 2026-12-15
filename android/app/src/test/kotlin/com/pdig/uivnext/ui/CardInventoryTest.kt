package com.pdig.uivnext.ui

import com.pdig.uivnext.model.VScreen
import com.pdig.uivnext.production.VNextProductionDependency
import org.junit.Assert.*
import org.junit.Test

class CardInventoryTest {
    @Test fun cardScenariosShareTheSamePrivacyGateAndDetail() {
        for (id in listOf("close_payment_instrument", "expiring_payment_card", "replace_payment_card")) {
            assertEquals(VScreen.CHANGE_CARD, productionPlanDestination(id))
            assertTrue(productionChangeMask(id, false, true, false))
        }
        assertFalse(isOngoingPlan("completed"))
        assertFalse(isOngoingPlan("cancelled"))
        assertFalse(isOngoingPlan("unexpected"))
        assertTrue(isOngoingPlan("in_progress"))
    }

    @Test fun paymentRoutesWorkBothWaysWithoutCrossingCapabilities() {
        fun edge(from: String, to: String, relation: String, cap: String = "payment") =
            VNextProductionDependency(from + to, from, from, relation, to, to, cap, "unknown")
        val edges = listOf(edge("a","w","funding_source"), edge("w","s","merchant_agreement"),
            edge("a","d","merchant_agreement"), edge("p","w","authenticates","authentication"),
            edge("w","a","merchant_agreement"))
        assertEquals(listOf(listOf("a","d"), listOf("a","w","s")), paymentRoutes("a", edges, setOf("w")))
        assertEquals(listOf(listOf("a","w","s")), paymentRoutes("s", edges, setOf("w")))
        assertTrue(paymentRoutes("p", edges, setOf("w")).isEmpty())
        assertEquals(listOf(listOf("a","d")), paymentRoutes("a", edges, emptySet()))
    }

    @Test fun batchRequiresDistinctNamesAndRejectsSecrets() {
        assertEquals(listOf("云盘","音乐"), inventoryNames(" 云盘\n音乐\n云盘"))
        assertTrue(inventoryNames("6222 8888 0000 0000").isEmpty())
        assertTrue(inventoryNames("password=example").isEmpty())
    }
}
