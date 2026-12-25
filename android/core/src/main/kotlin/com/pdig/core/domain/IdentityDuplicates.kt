package com.pdig.core.domain

import com.pdig.core.generated.IdentityAnchorSubtype
import com.pdig.core.generated.NodeKind

/**
 * Canonical §23 duplicate comparison key (review, not merge; frozen 2026-12-25).
 *
 * The key exists only at comparison time and is never persisted or used to
 * rewrite a user-confirmed identifier (§14/§23 property 2):
 * - phone_number: trim; remove formatting separators only (whitespace, '-',
 *   '(', ')', '.'); no country-code / dialing-context / provider inference;
 *   empty result → null.
 * - email_address: trim; split at last '@'; local part preserved verbatim
 *   (case-sensitive); domain lowercased; empty local or domain → null.
 * - other_identity / missing confirmed identifier → null.
 */
fun identityComparisonKey(subtype: IdentityAnchorSubtype, raw: String): String? {
    val trimmed = raw.trim()
    if (trimmed.isEmpty()) return null
    return when (subtype) {
        IdentityAnchorSubtype.PHONE_NUMBER -> {
            val compact = trimmed.filterNot { it.isWhitespace() || it == '\uFEFF' || it in "-()." }
            compact.ifEmpty { null }
        }
        IdentityAnchorSubtype.EMAIL_ADDRESS -> {
            val at = trimmed.lastIndexOf('@')
            if (at <= 0 || at == trimmed.length - 1) return null
            val local = trimmed.substring(0, at)
            val domain = trimmed.substring(at + 1).lowercase()
            "$local@$domain"
        }
        else -> null
    }
}

data class IdentityDuplicateNode(
    val id: String,
    val name: String,
    val kind: String,
    val archived: Boolean,
    val fieldsJson: String,
)

data class IdentityDuplicateCandidate(
    val id: String,
    val name: String,
)

/**
 * Pure read-only projection of §23 duplicate candidates.
 *
 * Never writes, merges, retires, edits, or re-times any node and never bumps
 * graphRevision. Only governed confirmed identifiers participate (bare
 * fields.subtype is ignored); same subtype + same non-null comparison key;
 * archived anchors are never candidates; deterministic order by name then id.
 */
fun findIdentityDuplicates(
    anchor: IdentityDuplicateNode,
    candidates: List<IdentityDuplicateNode>,
): List<IdentityDuplicateCandidate> {
    if (anchor.archived || NodeKind.fromWire(anchor.kind) != NodeKind.IDENTITY_ANCHOR) return emptyList()
    val decoded = confirmedIdentityAnchorProfile(NodeKind.IDENTITY_ANCHOR, anchor.fieldsJson)
        ?: return emptyList()
    val identifier = decoded.identifier ?: return emptyList()
    val key = identityComparisonKey(decoded.subtype, identifier.value) ?: return emptyList()

    val duplicates = mutableListOf<IdentityDuplicateCandidate>()
    for (node in candidates) {
        if (node.id == anchor.id || node.archived ||
            NodeKind.fromWire(node.kind) != NodeKind.IDENTITY_ANCHOR
        ) continue
        val other = confirmedIdentityAnchorProfile(NodeKind.IDENTITY_ANCHOR, node.fieldsJson)
            ?: continue
        val otherIdentifier = other.identifier ?: continue
        if (other.subtype != decoded.subtype) continue
        if (identityComparisonKey(other.subtype, otherIdentifier.value) == key) {
            duplicates.add(IdentityDuplicateCandidate(id = node.id, name = node.name))
        }
    }
    return duplicates.sortedWith(compareBy<IdentityDuplicateCandidate> { it.name }.thenBy { it.id })
}
