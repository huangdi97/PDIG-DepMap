# Web — Privacy Matrix (masking / projection)

Privacy model of this round: **render-layer non-presentation**, not confidentiality. Real protection is the
encrypted vault + lock. Web has **no `FLAG_SECURE` equivalent**, no clipboard blocking, no print blocking.

Masking primitive: `web/src/privacy/Sensitive.tsx`
— `Sensitive` (short values), `SensitiveLabel` (composites), `SensitiveText` (long text),
`maskedGovernanceReason` (governance gate while masked).

Key rule: when masked, the sensitive string is **not rendered at all** (not CSS blur). `未记录` and
`已遮蔽` are distinct states and are never substituted for each other.

## Surface matrix

| Surface        | Field                                                                    | Before                           | After                                                   | Status              |
| -------------- | ------------------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------- | ------------------- |
| Now            | attention `what` / `why` / `recommendedNextAction`                       | raw text                         | `SensitiveText`                                         | DONE                |
| Now            | `nextSteps.label` / `.detail`                                            | raw text                         | `SensitiveText`                                         | DONE                |
| Now            | key infrastructure name / issuer / plan title                            | masked                           | masked                                                  | DONE (pre-existing) |
| Infrastructure | node name / issuer / last4                                               | masked                           | masked                                                  | DONE (pre-existing) |
| Infrastructure | creation form subtype                                                    | wrote bare `fields.subtype`      | writes governed profile                                 | DONE                |
| Node detail    | name / issuer / last4                                                    | masked                           | masked                                                  | DONE (pre-existing) |
| Node detail    | raw `fields_json` dump                                                   | **all entries printed verbatim** | replaced by governed fields                             | DONE                |
| Node detail    | confirmed identifier                                                     | n/a                              | `Sensitive`                                             | DONE                |
| Node detail    | region facts (facet · ISO code)                                          | n/a                              | shown (not personal data)                               | DONE                |
| Node detail    | maintenance presence (counts only)                                       | n/a                              | shown (no values)                                       | DONE                |
| Findings       | `what` / `why` / `confirmedBasis` / `unknowns` / `recommendedNextAction` | raw text                         | `SensitiveText`                                         | DONE                |
| Records        | `title` / `subtitle`                                                     | raw text (no masking at all)     | `SensitiveText`                                         | DONE                |
| Change plan    | `plan.title`, `action.title`, `action.detail`                            | raw text                         | `SensitiveText`                                         | DONE                |
| Change center  | plan title                                                               | masked                           | masked                                                  | DONE (pre-existing) |
| Search         | result title (all types)                                                 | only `node` masked               | `SensitiveText` for title + detail                      | DONE                |
| Import         | proposal from/to, candidate label, drift names, `merchantRaw`            | masked                           | masked                                                  | DONE (pre-existing) |
| Import         | `<Select>` option labels of node names                                   | raw in `<option>` text           | masked placeholder + stable ordinal (`sensitive: true`) | DONE                |
| Change         | `<Select>` option labels of node names                                   | raw in `<option>` text           | masked placeholder + stable ordinal (`sensitive: true`) | DONE                |
| Node detail    | relation dialog peer `<Select>` option labels                            | raw in `<option>` text           | masked placeholder + stable ordinal (`sensitive: true`) | DONE                |
| Me             | diagnostics counts only                                                  | n/a                              | n/a                                                     | OK                  |

## Governance while masked

- `useMaskedGovernance()` + `MaskedGovernanceNote` are wired into every action that asserts reality:
  accept proposal, accept candidate, resolve drift (additional / replacement), confirm dependency,
  create dependency group. While masked the button is `disabled` with a `title` reason and the section
  shows a visible `role="note"` explanation. `reject` / `dismiss` / `ignore` stay enabled (they never add
  a claim to Reality). **DONE**.
- Node/plan pickers expose only masked labels while masked; the selected value stays identifiable by its
  ordinal, so the control remains operable. **DONE**.

## What is explicitly not claimed

- Printing, screenshots by the OS, clipboard, and browser extensions are outside Web control.
- `visibilitychange` veil is a DOM cover, not a secure surface.
- No claim that masking equals encryption.

## Evidence

- `web/tests/e2e/privacy-security.spec.ts` (E2E-26) — canary scan (`CANARY-*` names, issuer, identifier)
  over every screen while masked: body HTML, `aria-label`/`title` attributes, `<option>` texts, the
  relation dialog, the plan dialog, the import selects and the search overlay; plus the governance gate
  (disabled + reason) and the "unmask ⇒ same objects visible again" control assertion. **DONE**.
- Canary coverage now includes the long-text surfaces added in this round (findings / records / plan
  copy / next steps) because E2E-26 scans whole-screen HTML after opening each surface. **DONE**.
