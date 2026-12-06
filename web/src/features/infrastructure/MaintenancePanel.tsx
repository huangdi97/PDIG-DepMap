import { useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import type { MaintenanceOccurrence, NodeDetailProjection } from '../../runtime/protocol.ts'
import { Select, Badge, Button, Field, SectionHeader } from '../../components/primitives/index.tsx'
import {
  MaskedGovernanceNote,
  SensitiveText,
  useMaskedGovernance,
} from '../../privacy/Sensitive.tsx'

/**
 * 维护资料面板 —— 唯一写入入口是既有的 command 通道：
 * - `update_maintenance_fact`：只写受治理 facts（kind / valueType 来自 Core 词表，写后由 decoder 复验）。
 * - `complete_maintenance`：只写 `last_completed_at = now`，不推算下一次到期日。
 *
 * occurrence 投影：只有 Core 记录过 `next_due_at` 才有到期日；没有记录一律显示
 * 「到期日未记录」，不根据 cadence 推算（那会编造日期）。
 */
const OCCURRENCE_LABEL: Record<MaintenanceOccurrence['status'], string> = {
  overdue: '已过期',
  due_soon: '30 天内到期',
  scheduled: '已排期',
  no_date: '到期日未记录',
}

const STATUS_TONE: Record<MaintenanceOccurrence['status'], 'warn' | 'ok' | 'neutral'> = {
  overdue: 'warn',
  due_soon: 'warn',
  scheduled: 'ok',
  no_date: 'neutral',
}

const FACT_LABEL: Record<string, string> = {
  card_annual_fee_amount: '年费金额',
  card_annual_fee_currency: '年费币种',
  card_billing_day: '账单日',
  card_payment_due_day: '还款日',
  card_autopay_mode: '自动还款方式',
  number_billing_mode: '计费方式',
  number_plan_cost: '套餐费用',
  number_plan_currency: '套餐币种',
  number_renewal_method: '续费方式',
}

const SCHEDULE_LABEL: Record<string, string> = {
  card_annual_fee_checkpoint: '年费检查',
  card_billing_checkpoint: '账单检查',
  card_payment_due_checkpoint: '还款检查',
  number_keep_alive: '保号维护',
  number_plan_renewal: '套餐续费',
  fact_freshness_review: '资料复核',
  custom_maintenance: '自定义维护',
}

export function MaintenancePanel({
  detail,
  onChanged,
}: {
  detail: NodeDetailProjection
  onChanged: () => void
}): ReactNode {
  const { runCommand, notify } = useRuntime()
  const { masked, reason } = useMaskedGovernance()
  const [kind, setKind] = useState(detail.maintenanceEditor.factKinds[0] ?? '')
  const [valueType, setValueType] = useState(detail.maintenanceEditor.valueTypes[0] ?? 'text')
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const saveFact = async (): Promise<void> => {
    if (kind === '' || value.trim() === '') {
      notify('请选择字段并填写值', 'error')
      return
    }
    setBusy('fact')
    const result = await runCommand({
      type: 'update_maintenance_fact',
      nodeId: detail.node.id,
      kind,
      valueType,
      value: value.trim(),
    })
    setBusy(null)
    if (result) {
      setValue('')
      onChanged()
    }
  }

  const complete = async (scheduleId: string): Promise<void> => {
    setBusy(scheduleId)
    const result = await runCommand({
      type: 'complete_maintenance',
      nodeId: detail.node.id,
      scheduleId,
    })
    setBusy(null)
    if (result) onChanged()
  }

  const occurrences = detail.maintenanceOccurrences

  return (
    <section className="panel" data-testid="maintenance-panel">
      <SectionHeader
        title="维护资料"
        detail="只记录你确认过的维护事实与到期日；未记录不等于无需维护，系统不会替你推算日期。"
      />

      {detail.maintenance.version === null ? (
        <p className="form-note" data-testid="maintenance-empty">
          尚未记录维护资料（未记录 ≠ 已免费 / 无需维护）。你可以从下面的受控字段开始记录。
        </p>
      ) : (
        <ul className="maintenance-facts" data-testid="maintenance-facts">
          {detail.maintenance.facts.map((fact) => (
            <li key={fact.id} className="maintenance-fact">
              <span className="maintenance-fact-label">{FACT_LABEL[fact.kind] ?? fact.kind}</span>
              <span className="maintenance-fact-value">
                <SensitiveText value={String(fact.value)} />
              </span>
              <span className="maintenance-fact-meta">
                {fact.verificationBasisType} · {fact.confirmedAt}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h3>到期项</h3>
      {occurrences.length === 0 ? (
        <p className="form-note" data-testid="maintenance-occurrences-empty">
          没有已记录的维护节点。没有记录不代表不需要维护。
        </p>
      ) : (
        <ul className="maintenance-occurrences" data-testid="maintenance-occurrences">
          {occurrences.map((occurrence) => (
            <li
              key={occurrence.scheduleId}
              className="maintenance-occurrence"
              data-testid="maintenance-occurrence"
              data-status={occurrence.status}
            >
              <span className="maintenance-occurrence-label">
                {SCHEDULE_LABEL[occurrence.kind] ?? occurrence.kind}
              </span>
              <Badge tone={STATUS_TONE[occurrence.status]}>
                {OCCURRENCE_LABEL[occurrence.status]}
              </Badge>
              <span className="maintenance-occurrence-due">
                {occurrence.dueAt === null ? '到期日未记录（不推算）' : occurrence.dueAt}
              </span>
              <span className="maintenance-occurrence-meta">
                上次完成：{occurrence.lastCompletedAt ?? '未记录'}
              </span>
              <Button
                onClick={() => void complete(occurrence.scheduleId)}
                disabled={busy !== null || masked}
                title={reason ?? undefined}
              >
                记录一次完成（今天）
              </Button>
            </li>
          ))}
        </ul>
      )}
      <MaskedGovernanceNote reason={reason} />

      <div className="maintenance-editor" data-testid="maintenance-editor">
        <h3>记录受控字段</h3>
        <p className="form-note">
          字段与值类型来自 Canonical 词表；写入会经过 Core 的 decoder 复验，无效值不会落盘。
        </p>
        <div className="inline-fields">
          <Select
            label="维护字段"
            value={kind}
            onChange={setKind}
            options={detail.maintenanceEditor.factKinds.map((entry) => ({
              value: entry,
              label: FACT_LABEL[entry] ?? entry,
            }))}
          />
          <Select
            label="值类型"
            value={valueType}
            onChange={setValueType}
            options={detail.maintenanceEditor.valueTypes.map((entry) => ({
              value: entry,
              label: entry,
            }))}
          />
          <Field
            label="值"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            hint="只填你确认过的值；不要填猜测。"
          />
        </div>
        <Button variant="primary" onClick={() => void saveFact()} disabled={busy !== null}>
          {busy === 'fact' ? '正在保存…' : '保存事实'}
        </Button>
      </div>
    </section>
  )
}
