# Web — Privacy Matrix (masking / projection)

Privacy model of this round: **render-layer non-presentation**, not confidentiality. Real protection is the
encrypted vault + lock. Web has **no `FLAG_SECURE` equivalent**, no clipboard blocking, no print blocking.

Masking primitive: `web/src/privacy/Sensitive.tsx`
— `Sensitive` (short values), `SensitiveLabel` (composites), `SensitiveText` (long text),
`maskedGovernanceReason` (governance gate while masked).

Key rule: when masked, the sensitive string is **not rendered at all** (not CSS blur). `未记录` and
`已遮蔽` are distinct states and are never substituted for each other.

## Surface matrix

| Surface        | Field                                                                    | Before                           | After                              | Status              |
| -------------- | ------------------------------------------------------------------------ | -------------------------------- | ---------------------------------- | ------------------- |
| Now            | attention `what` / `why` / `recommendedNextAction`                       | raw text                         | `SensitiveText`                    | DONE                |
| Now            | `nextSteps.label` / `.detail`                                            | raw text                         | `SensitiveText`                    | DONE                |
| Now            | key infrastructure name / issuer / plan title                            | masked                           | masked                             | DONE (pre-existing) |
| Infrastructure | node name / issuer / last4                                               | masked                           | masked                             | DONE (pre-existing) |
| Infrastructure | creation form subtype                                                    | wrote bare `fields.subtype`      | writes governed profile            | DONE                |
| Node detail    | name / issuer / last4                                                    | masked                           | masked                             | DONE (pre-existing) |
| Node detail    | raw `fields_json` dump                                                   | **all entries printed verbatim** | replaced by governed fields        | DONE                |
| Node detail    | confirmed identifier                                                     | n/a                              | `Sensitive`                        | DONE                |
| Node detail    | region facts (facet · ISO code)                                          | n/a                              | shown (not personal data)          | DONE                |
| Node detail    | maintenance presence (counts only)                                       | n/a                              | shown (no values)                  | DONE                |
| Findings       | `what` / `why` / `confirmedBasis` / `unknowns` / `recommendedNextAction` | raw text                         | `SensitiveText`                    | DONE                |
| Records        | `title` / `subtitle`                                                     | raw text (no masking at all)     | `SensitiveText`                    | DONE                |
| Change plan    | `plan.title`, `action.title`, `action.detail`                            | raw text                         | `SensitiveText`                    | DONE                |
| Change center  | plan title                                                               | masked                           | masked                             | DONE (pre-existing) |
| Search         | result title (all types)                                                 | only `node` masked               | `SensitiveText` for title + detail | DONE                |
| Import         | proposal from/to, candidate label, drift names, `merchantRaw`            | masked                           | masked                             | DONE (pre-existing) |
| Import         | `<Select>` option labels of node names                                   | raw                              | raw                                | **OPEN**            |
| Change         | `<Select>` option labels of node names                                   | raw                              | raw                                | **OPEN**            |
| Me             | diagnostics counts only                                                  | n/a                              | n/a                                | OK                  |

## Governance while masked

- `maskedGovernanceReason(masked)` exists and returns an explicit reason. It is **not yet wired into**
  accept-proposal / resolve-drift buttons: those still rely on the user having read the masked placeholder.
  **OPEN** — required by the Goal ("遮蔽状态下禁用需要读证据的操作").
- Node/plan pickers still expose names in `<option>` text while masked. **OPEN**.

## What is explicitly not claimed

- Printing, screenshots by the OS, clipboard, and browser extensions are outside Web control.
- `visibilitychange` veil is a DOM cover, not a secure surface.
- No claim that masking equals encryption.

## Evidence

- `web/tests/e2e/privacy-security.spec.ts` (E2E-10) — canary scan over visible text, `aria-label`,
  `title`, and search while masked; passes on the new projection.
- `web/tests/e2e/privacy-security.spec.ts` (E2E-11/13/14) — restore equivalence, tamper, multi-tab.
- Canary coverage for the **newly masked** long-text surfaces (findings/records/plan) is **not yet
  extended**; the current E2E-10 asserts the surfaces it already covered. **OPEN**.
