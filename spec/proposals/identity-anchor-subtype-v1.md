# Identity Anchor Subtype v1 — Canonical Proposal

> Status: **R37 CANONICAL CONTRACT IMPLEMENTED / IDENTIFIER VALUE + MANUAL CREATE STILL GATED**
>
> Date: 2026-10-09
>
> Motivation: R19 can safely render `payment_instrument` as a financial asset,
> but current production `identity_anchor` is too coarse to prove that an object
> is a phone number or an email address. The Android reference must not infer
> subtype from names, prefixes, providers, or UI shape.

## 1. Problem

Canonical already defines:

```text
NodeKind.IDENTITY_ANCHOR
ChangePrimitive subjectSubtype = "phone_number"
replace_phone_number = REPLACE × identity_anchor(phone_number)
```

but `Node` does not currently carry a governed subtype field.

That leaves an unsafe gap:

```text
identity_anchor
  ? phone number
  ? email
  ? another identity anchor
```

A production UI cannot legally turn every `identity_anchor` into the Number
experience merely because a name happens to look like `+86 ...`.

## 2. Proposed semantic field

Add a nullable, typed subtype to `Node`.

Conceptual shape:

```text
Node
  ...
  kind
  subtype?       // governed enum; null = unknown / not applicable
  ...
```

For v1, only `identity_anchor` uses the subtype vocabulary.

Proposed enum:

```text
IdentityAnchorSubtype
  PHONE_NUMBER
  EMAIL_ADDRESS
  OTHER_IDENTITY
```

R37 freezes the storage representation without adding a platform-private column:

~~~text
logical field:
  Node.identityAnchorProfile.subtype : IdentityAnchorSubtype

physical storage:
  nodes.fields_json.identity_anchor_profile = {
    "version": 1,
    "subtype": "phone_number | email_address | other_identity",
    "verification_basis_type": "user_confirmed | authoritative_source",
    "confirmed_at": "ISO-8601",
    "evidence_refs": []
  }
~~~

This is a **Canonical governed structured field** inside the existing cross-platform
`Node.fields` object. It is not a free-form Android convention.

A bare legacy/prototype key such as:

~~~json
{"subtype":"phone_number"}
~~~

is **not confirmation authority** and must never activate the Number surface.

## 3. Truth rules

```text
kind = identity_anchor, subtype = PHONE_NUMBER
→ may bind the consumer Number surface

kind = identity_anchor, subtype = EMAIL_ADDRESS
→ may bind the consumer Email identity surface

kind = identity_anchor, subtype = null / OTHER_IDENTITY
→ generic identity surface
```

Forbidden inference:

- regex on the node name;
- leading `+` / country code;
- provider/carrier-looking text;
- `recovers` or `authenticates` edges;
- a scenario being opened for the node;
- UI preset/theme;
- locale/region.

A phone-looking label is not subtype evidence.

## 4. Confirmation / evidence

Subtype is Personal Reality.

Allowed authority transitions:

```text
manual user creation/confirmation
authoritative source (future governed source)
Observation → Proposal → Review → Confirm
```

Machine extraction may propose:

```text
candidate subtype = PHONE_NUMBER
```

but cannot write the confirmed subtype by itself.

## 5. Migration

Existing databases:

~~~text
all existing identity_anchor nodes
without a valid governed identity_anchor_profile
→ subtype = unknown
→ generic identity surface
~~~

Migration/activation MUST NOT inspect:
- node name;
- provider/carrier-like text;
- phone/email syntax;
- edges;
- legacy bare `fields_json.subtype`.

Historical prototype data may contain `fields_json.subtype`. R37 treats that key
as ungoverned metadata. It may become a **review candidate**, but it cannot be
silently copied into `identity_anchor_profile`.

Because the governed profile lives inside the existing `fields_json` payload
column, no physical column migration is required solely for subtype. The activation
still requires Canonical/codegen/conformance/runtime gates because the **meaning**
is new even when the bytes fit the existing storage envelope.

## 6. Change primitive integration

The existing scenario:

```text
replace_phone_number
subjectKind = identity_anchor
subjectSubtype = phone_number
```

should become enforceable against Reality.

Before plan creation:

```text
target.kind == identity_anchor
AND target.subtype == PHONE_NUMBER
```

Otherwise:

```text
REJECT / NEEDS_REVIEW
```

Do not silently coerce a generic anchor into a phone number merely because the
user entered the phone-replacement scenario.

## 7. Failure-domain integration

This proposal does not change FailureDomain semantics.

A confirmed phone node may participate in:

```text
FailureDomainKind.PHONE_NUMBER
```

but:

```text
PHONE_NUMBER failure domain
!= automatic proof that every member node is a phone subtype
```

The domain still requires explicit confirmed Reality.

## 8. Android Production VNext binding — R37 implemented

R37 now consumes the governed profile directly from production Reality:

```text
identity_anchor + valid governed PHONE_NUMBER profile
→ PHONE_IDENTITY production surface
→ Number list/detail/search/Impact
→ replace_phone_number entry

identity_anchor + valid governed EMAIL_ADDRESS profile
→ EMAIL_IDENTITY production surface
→ Email list/detail/search

identity_anchor + missing/invalid profile
→ IDENTITY_ANCHOR_GENERIC

bare fields_json.subtype
→ IDENTITY_ANCHOR_GENERIC
```

The production read model carries confirmation basis / confirmed_at / evidence refs
without inventing an identifier value.

The write path also fails closed: `PlanRepository.createPlanForScenario` re-validates
the scenario target kind and governed PHONE_NUMBER subtype before creating a
`replace_phone_number` plan. UI routing is therefore not subtype authority.

R19/R37 synthetic reference fixtures may demonstrate richer Number visuals, but
fixture values remain separate from production Reality.

## 9. Privacy

Subtype does not make the raw identifier safe to display.

Phone/email values remain subject to:
- privacy masking;
- screenshot policy;
- local alias presentation;
- secure-window policy where applicable.

A user alias remains Presentation Layer and never changes subtype.

## 10. Cross-platform implementation order

```text
1. Approve spec vocabulary
2. Allocate schema/payload version if required
3. DB migration
4. serialization + .depmap migration
5. codegen
6. golden fixtures
7. negative fixtures
8. Kotlin / Swift / ArkTS / Desktop conformance
9. creation/review UI
10. production VNext binding
```

No Android-only `fields_json["subtype"]` shortcut.

## 11. Required conformance cases

Positive:
- confirmed phone subtype round-trips across all runtimes;
- confirmed email subtype round-trips;
- subtype survives backup/restore.

Negative:
- phone-looking node name + subtype null stays generic;
- email-looking node name + subtype null stays generic;
- recovery edge does not imply phone/email;
- proposal does not become confirmed subtype;
- unknown enum fails closed according to schema policy.

Migration:
- old payload identity anchors migrate to subtype null;
- byte/semantic compatibility rules are explicit for every supported payload
  version.

## 12. Acceptance effect

This proposal closes one specific production gap:

```text
coarse identity_anchor
→ governed consumer identity subtype
```

It does **not** add:
- carrier detection;
- live SIM/eSIM state;
- phone ownership verification;
- provider account synchronization;
- automatic recovery-path confirmation.

Those remain separate capabilities.

## 13. R37 implementation decision

```text
IDENTITY_SUBTYPE_DESIGN = COMPLETE
GOVERNED_PROFILE_STORAGE = IMPLEMENTED_IN_CANONICAL_CONTRACT
CANONICAL_ENUMS = GENERATED
KOTLIN_SWIFT_ARKTS_DECODERS = SOURCE_IMPLEMENTED
IDENTITY_PROFILE_CONFORMANCE = REGISTERED_5_CASES
ANDROID_REFERENCE = MAY_DEMONSTRATE_RICHER_SYNTHETIC_PHONE_UI
PRODUCTION_CONFIRMED_PHONE = PHONE_IDENTITY
PRODUCTION_CONFIRMED_EMAIL = EMAIL_IDENTITY
PRODUCTION_UNCONFIRMED_OR_INVALID = GENERIC_IDENTITY
RAW_IDENTIFIER_VALUE = R38_GOVERNED_NESTED_IDENTIFIER
MANUAL_NUMBER_EMAIL_CREATE = R38_SOURCE_IMPLEMENTED_ANDROID_AUTHORITY
```


## 14. Identifier value is separate from subtype

Subtype answers **what kind of anchor this is**. It must not be overloaded with the
identifier value itself.

R38 keeps the R37 profile version and adds an **optional independently confirmed**
nested identifier:

~~~text
Node.fields.identity_anchor_profile
  version
  subtype
  verification_basis_type
  confirmed_at
  evidence_refs[]
  identifier?:
    value
    verification_basis_type
    confirmed_at
    evidence_refs[]
~~~

This intentionally supports two valid states:

~~~text
confirmed subtype only
confirmed subtype + confirmed identifier value
~~~

A malformed/missing nested identifier does **not** destroy a valid confirmed subtype;
it simply leaves the raw value unavailable.

No comparisonKey/providerLabel/regionCode is introduced in R38. Those remain separate
future/governed facts rather than being inferred from the identifier.

The physical JSON envelope is shared by all runtimes and already round-trips in
graph payload v3; the **profile schema and provenance requirements** are the
Canonical contract.

Permanent invariant:

~~~text
bare/free-form fields_json subtype
!= Canonical subtype authority

governed identity_anchor_profile
+ valid enum
+ confirmation basis
+ confirmed_at
= subtype Reality
~~~

## 15. Normalization and duplicate review

### Phone

- preserve the user-confirmed value separately from any comparison form;
- E.164 normalization is allowed only when enough confirmed dialing context exists;
- locale/current SIM/provider lookup must not silently supply missing Reality;
- number recycling means equal values do not prove continuous ownership.

### Email

- preserve the user-confirmed address;
- domain comparison may be case-insensitive;
- do not globally rewrite the local part;
- provider-specific dot/plus alias rules are Provider Knowledge, not universal
  Canonical semantics.

Do not enforce silent semantic merging on a normalized value.

~~~text
same subtype + same comparison key
→ duplicate candidate / Human Review
→ user decides merge / keep separate
~~~

## 16. Recovery semantics are not subtype semantics

Permanent rule:

~~~text
PHONE_NUMBER / EMAIL_ADDRESS
!= recovery role
!= unique recovery path
!= current availability
~~~

A confirmed `recovers` edge can establish a recovery relationship. It still does
not prove uniqueness or path independence.

Likewise, during a Recovery Incident:

~~~text
PHONE_NUMBER
!= SMS currently reachable

EMAIL_ADDRESS
!= mailbox currently accessible
~~~

Availability belongs to explicit incident/runtime evidence.

## 17. Manual Establish unlock

R24 correctly kept Number/Email manual creation non-executable while subtype was
ungoverned. R37/R38 now satisfy that specific authority prerequisite.

The authoritative R38 transaction is:

~~~text
Manual Number
→ create Node(identity_anchor)
→ write confirmed subtype PHONE_NUMBER
→ write independently confirmed exact identifier value
→ graphRevision bump exactly once
→ no Dependency auto-created

Manual Email
→ create Node(identity_anchor)
→ write confirmed subtype EMAIL_ADDRESS
→ write independently confirmed exact identifier value
→ graphRevision bump exactly once
→ no Dependency auto-created
~~~

Android Production VNext now binds this transaction through
`AppContainer.createManualIdentityAnchor` and the Manual Establish gateway/form.

Node creation, subtype confirmation and identifier confirmation are atomic at the
logical Reality boundary. A half-created generic node must not be presented as a
successfully saved Number/Email.

Equal identifier values do not silently merge objects; duplicate review remains a
future Human Review capability.

## 18. Lifecycle / Identity Context composition

Subtype does not own lifecycle or personal grouping.

~~~text
IdentityAnchorProfile(PHONE_NUMBER)
+
MaintenanceSchedule(NUMBER_KEEP_ALIVE)
+
confirmed Dependency graph
+
IdentityContext membership
+
FailureDomain
= richer Number experience
~~~

Each layer retains separate authority.

Example query:

~~~text
subtype = PHONE_NUMBER
∩ IdentityContext = UK Financial
∩ Region = GB
~~~

is a query intersection, not a new NodeKind or Dependency.

## 19. External security research alignment

External guidance supports keeping identifier type, authenticator lifecycle and
recovery authority separate.

- NIST SP 800-63-4 (final July 2025) treats authenticator management and recovery as
  explicit identity lifecycle processes:
  https://csrc.nist.gov/pubs/sp/800/63/4/final
- FIDO guidance distinguishes synced passkeys, device-bound credentials, backup
  authenticators and account recovery:
  https://fidoalliance.org/white-paper-displace-password-otp-authentication-with-passkeys/
- Apple Recovery Contacts have provider-specific establishment and recovery
  semantics beyond an email/phone label:
  https://support.apple.com/guide/security/account-recovery-contact-security-secafa525057/web
- Google explicitly treats recovery phone/email as maintained recovery information:
  https://support.google.com/accounts/answer/17299765

These sources are design inputs only. They do not create PDIG Reality.

## 20. Expanded acceptance matrix

Additional required cases:

~~~text
IAS-01 confirmed PHONE_NUMBER maps to Number surface
IAS-02 confirmed EMAIL_ADDRESS maps to Email surface
IAS-03 null subtype stays Generic Identity
IAS-04 proposal subtype never changes production surface
IAS-05 CONFIRMED_SUBTYPE_ONLY is valid without raw identifier
IAS-06 phone comparison normalization requires confirmed dialing context
IAS-07 email local part is not globally rewritten
IAS-08 duplicate comparison creates review, not silent merge
IAS-09 subtype profile on non-identity node is rejected
IAS-10 phone/email subtype creates no recovery edge
IAS-11 recovery edge creates no unique-recovery finding
IAS-12 presentation alias rename changes no subtype/value
IAS-13 legacy migration performs zero heuristic classification
IAS-14 manual Node + subtype confirmation is atomic
IAS-15 confirmed subtype mutation bumps graphRevision exactly once
IAS-16 raw identifier is absent from logs/analytics evidence
~~~

Updated stop line:

~~~text
IDENTITY_SUBTYPE_DESIGN = COMPLETE
IDENTITY_SUBTYPE_STORAGE_MAPPING = FROZEN_R37
IDENTITY_SUBTYPE_ENUM = REGISTERED_IN_CANONICAL_SPEC
IDENTITY_PROFILE_DECODERS = IMPLEMENTED_KOTLIN_SWIFT_ARKTS
IDENTITY_PROFILE_CONFORMANCE = 5_CASES_REGISTERED
IDENTITY_VALUE_NORMALIZATION_DESIGN = COMPLETE
MANUAL_NUMBER_EMAIL_CREATE_DESIGN = COMPLETE
BARE_FIELDS_JSON_SUBTYPE = NOT_AUTHORITY
CANONICAL_RUNTIME_PROFILE_READ = SOURCE_IMPLEMENTED
PRODUCTION_PHONE_EMAIL_MAPPING = SOURCE_IMPLEMENTED
REPLACE_PHONE_TARGET_SUBTYPE_GATE = SOURCE_IMPLEMENTED
RAW_IDENTIFIER_VALUE_CANONICAL = SOURCE_IMPLEMENTED_R38
MANUAL_NUMBER_EMAIL_CREATE_AUTHORITY = SOURCE_IMPLEMENTED_R38
IDENTIFIER_PROVIDER_REGION_INFERENCE = FORBIDDEN
IDENTIFIER_DUPLICATE_AUTO_MERGE = FORBIDDEN
~~~

---

## 21. Subtype re-confirmation (governed write path, frozen 2026-12-16)

§17 defines the atomic *creation* transaction. Real journeys also need a
**classification correction**: an anchor confirmed as `other_identity` may in fact be
a phone number. This section freezes the governed re-confirmation write path.

```text
set_identity_subtype(anchorId, subtype):
  1. node.kind == identity_anchor            (else REJECT)
  2. subtype ∈ IDENTITY_ANCHOR_SUBTYPES      (else REJECT, before any write)
  3. write identity_anchor_profile v1:
       subtype (new), verification_basis_type = user_confirmed,
       confirmed_at = now, evidence_refs noting re-confirmation
  4. identifier (if currently confirmed) is PRESERVED VERBATIM
  5. re-decode fail-closed after write       (invalid structure never persists)
  6. graphRevision bumps exactly once per write (node update path)
```

Permanent properties:

1. **The identifier is an independently confirmed value (§14/R38).** Subtype
   correction must not touch, re-time, or drop it. If the preserved value does not
   belong to the new subtype kind, that is the user's visible decision to make —
   the UI must disclose the preservation honestly; retiring the anchor and creating
   a new one remains the conservative alternative.
2. **Machine never infers subtype (§3 unchanged).** The new subtype comes only from
   an explicit user selection over the governed vocabulary.
3. **Fail-closed.** The write path re-decodes the resulting fields through the same
   governed decoder; a structure the decoder does not accept never persists.
4. **No silent merge.** Re-confirmation never merges, splits, or retires nodes; it
   only rewrites the classification of the one anchor.

Out of scope (remains future work): adding or changing a confirmed identifier
value after creation; changing the number of a live anchor is modeled by retiring
the anchor (or change-plan flows), never by editing the value in place.

---

## 22. Identifier confirmation (add path, frozen 2026-12-17)

§21 froze subtype re-confirmation and left identifier handling out of scope. This
section freezes the governed **add** path for subtype-only anchors:

```text
set_identity_identifier(anchorId, value):
  1. node.kind == identity_anchor                    (else REJECT)
  2. current profile confirmed                       (else REJECT: subtype comes first)
  3. current identifier == null                      (else REJECT, see property 1)
  4. subtype ∈ { phone_number, email_address }       (other_identity carries no identifier)
  5. value non-empty after trim                      (else REJECT)
  6. write identifier: { value, verification_basis_type = user_confirmed,
     confirmed_at = now, evidence_refs noting the add path };
     subtype / basis / confirmed_at / evidence_refs of the existing
     profile are preserved verbatim (the identifier is independent, §14)
  7. re-decode fail-closed after write
  8. graphRevision bumps exactly once (node update path)
```

Permanent properties:

1. **A confirmed identifier is immutable.** Property 3 rejects the add when an
   identifier is already confirmed; editing a value in place is forbidden — the
   conservative path is retiring the anchor and creating a new one. This upholds
   §21's out-of-scope decision.
2. **other_identity anchors never carry an identifier** (decoder rule, §14); the
   add path enforces this before writing.
3. **Fail-closed.** The resulting fields must re-decode with the new identifier
   visible; anything the decoder rejects never persists.
4. **No silent merge.** The add path touches exactly one field of exactly one
   anchor and never merges, splits, retires, or re-times the subtype confirmation.

---

## 23. Duplicate identifier candidate (review, not merge; frozen 2026-12-25)

§15 requires duplicate comparison to create review, not silent merge (IAS-08).
This section freezes the conservative comparison key and the review surface. It
adds **no** write path.

```text
compare_key(subtype, raw):
  phone_number:  trim; remove formatting separators only (space, '-', '(', ')', '.');
                 no country-code / dialing-context / provider inference;
                 empty result → null
  email_address: trim; split at last '@';
                 local part preserved verbatim (case-sensitive);
                 domain lowercased; empty local or domain → null
  other_identity / missing confirmed identifier → null

duplicate_candidates(anchor):
  active (non-archived) identity_anchor nodes with a confirmed identifier,
  same subtype, same non-null compare_key, excluding the anchor itself,
  ordered deterministically by name, then id.
```

Permanent properties:

1. **Review only.** Detection never merges, retires, edits, or re-times any node
   and never bumps graphRevision. This section adds no write command.
2. **No silent normalization.** Stored raw values are never rewritten; the
   comparison key exists only at comparison time and is never persisted.
3. **Subtype-scoped.** A phone and an email never compare equal, even if the raw
   strings are identical.
4. **Archived anchors are not candidates.** Retire-and-recreate (§22 property 1)
   remains the legal path for changing a confirmed value.
5. **The review surface discloses "系统不会自动合并"**, names the candidate(s), and
   lets the user navigate to them; keeping both separate is always a valid outcome.

Acceptance mapping: IAS-06 (the key never infers dialing context), IAS-07 (the
email local part is never rewritten), IAS-08 (duplicate comparison creates review,
not silent merge).
