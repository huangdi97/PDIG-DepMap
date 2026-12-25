package com.pdig.core.domain

import com.pdig.core.generated.IdentityAnchorSubtype
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test

/**
 * §23 身份标识重复候选（review, not merge）—— 比较键与候选查找。
 * 与 core/tests/domain/identity-duplicates.test.ts 同语义、同保守纪律。
 */
class IdentityDuplicatesTest {
    private fun anchor(
        id: String,
        name: String,
        subtype: String,
        value: String?,
        archived: Boolean = false,
        kind: String = "identity_anchor",
    ): IdentityDuplicateNode {
        val identifier = if (value == null) "" else
            ""","identifier":{"value":"$value",""" +
                """"verification_basis_type":"user_confirmed",""" +
                """"confirmed_at":"2026-12-20T00:00:00Z",""" +
                """"evidence_refs":["test:identifier"]}"""
        val fields = """{"identity_anchor_profile":{"version":1,"subtype":"$subtype",""" +
            """"verification_basis_type":"user_confirmed",""" +
            """"confirmed_at":"2026-12-20T00:00:00Z",""" +
            """"evidence_refs":["test:anchor"]$identifier}}"""
        return IdentityDuplicateNode(id, name, kind, archived, fields)
    }

    @Test
    fun phoneRemovesFormattingSeparatorsOnly() {
        assertEquals("13800000000", identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, " 138 0000 0000 "))
        assertEquals("13800000000", identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, "138-0000-0000"))
        assertEquals("13800000000", identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, "(138) 0000.0000"))
    }

    @Test
    fun phoneNeverInfersCountryCodeOrDialingContext() {
        assertEquals("+8613800000000", identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, "+86 138 0000 0000"))
        assertNull(identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, "   "))
        assertNull(identityComparisonKey(IdentityAnchorSubtype.PHONE_NUMBER, " - ( ) . "))
    }

    @Test
    fun emailLowercasesDomainAndPreservesLocalPartVerbatim() {
        assertEquals(
            "Alice@example.com",
            identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "Alice@Example.COM"),
        )
        assertEquals(
            "Alice@example.com",
            identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "Alice@example.com"),
        )
        assertEquals(
            "a@b@example.com",
            identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "a@b@Example.com"),
        )
        assertNull(identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "no-at-sign"))
        assertNull(identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "@example.com"))
        assertNull(identityComparisonKey(IdentityAnchorSubtype.EMAIL_ADDRESS, "alice@"))
    }

    @Test
    fun otherIdentityHasNoComparisonKey() {
        assertNull(identityComparisonKey(IdentityAnchorSubtype.OTHER_IDENTITY, "anything"))
    }

    @Test
    fun sameSubtypeAndKeyYieldDeterministicCandidatesExcludingSelf() {
        val a = anchor("n-a", "主号 A", "phone_number", "138 0000 0000")
        val b = anchor("n-b", "主号 B", "phone_number", "13800000000")
        val c = anchor("n-c", "主号 C", "phone_number", "138-0000-0000")
        val other = anchor("n-x", "别的号码", "phone_number", "13900000000")
        assertEquals(
            listOf(IdentityDuplicateCandidate("n-b", "主号 B"), IdentityDuplicateCandidate("n-c", "主号 C")),
            findIdentityDuplicates(a, listOf(a, b, c, other)),
        )
        assertEquals(
            listOf(IdentityDuplicateCandidate("n-a", "主号 A"), IdentityDuplicateCandidate("n-c", "主号 C")),
            findIdentityDuplicates(b, listOf(a, b, c, other)),
        )
    }

    @Test
    fun archivedAnchorsAreNeverCandidates() {
        val a = anchor("n-a", "主号 A", "phone_number", "13800000000")
        val archived = anchor("n-b", "旧主号", "phone_number", "13800000000", archived = true)
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(a, listOf(a, archived)))
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(archived, listOf(a, archived)))
    }

    @Test
    fun differentSubtypesNeverCompare() {
        val phone = anchor("n-a", "号码", "phone_number", "same@example.com")
        val email = anchor("n-b", "邮箱", "email_address", "same@example.com")
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(phone, listOf(phone, email)))
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(email, listOf(phone, email)))
    }

    @Test
    fun ungovernedProfilesAndNonAnchorNodesDoNotParticipate() {
        val other = anchor("n-a", "其他", "other_identity", "13800000000")
        val noIdentifier = anchor("n-b", "无标识", "phone_number", null)
        val bareSubtype = IdentityDuplicateNode(
            "n-c", "裸 subtype", "identity_anchor", false,
            """{"subtype":"phone_number","identifier":"13800000000"}""",
        )
        val card = anchor("n-card", "卡", "phone_number", "13800000000", kind = "payment_instrument")
        val real = anchor("n-d", "真锚点", "phone_number", "13800000000")
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(other, listOf(other, real)))
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(noIdentifier, listOf(noIdentifier, real)))
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(bareSubtype, listOf(bareSubtype, real)))
        assertEquals(emptyList<IdentityDuplicateCandidate>(), findIdentityDuplicates(real, listOf(real, card)))
    }

    @Test
    fun projectionIsReadOnly() {
        val a = anchor("n-a", "主号 A", "phone_number", "138 0000 0000")
        val b = anchor("n-b", "主号 B", "phone_number", "13800000000")
        val snapshot = listOf(a, b).toString()
        findIdentityDuplicates(a, listOf(a, b))
        assertEquals(snapshot, listOf(a, b).toString())
    }
}
