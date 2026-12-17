import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import { navigate } from '../../app/routes.ts'
import { useRegionParam } from '../../app/region.ts'
import { KIND_LABEL, kindLabel } from '../../app/labels.ts'
import type { InfrastructureProjection, NodeCreatePayload } from '../../runtime/protocol.ts'
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Loading,
  Select,
} from '../../components/primitives/index.tsx'
import { Sensitive } from '../../privacy/Sensitive.tsx'
import { RegionBanner } from '../region/RegionLens.tsx'

export function InfrastructureView(): ReactNode {
  const { runQuery, revision } = useRuntime()
  const [data, setData] = useState<InfrastructureProjection | null>(null)
  const [filter, setFilter] = useState<string>('all')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)
  const [region, setRegion] = useRegionParam()

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void runQuery({ type: 'get_infrastructure' }).then((result) => {
      if (cancelled) return
      setData(result)
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [runQuery, revision])

  /**
   * 地区视角：只筛已确认对象，且只认 Core 投影出来的 `regionTerritory`。
   * 归档对象不进入地区 bucket（与 Region Lens 计数口径一致），因此地区视角下不显示归档开关。
   */
  const scoped = useMemo(() => {
    if (!data) return []
    if (region === null) return data.nodes
    return data.nodes.filter((node) => !node.archived && node.regionTerritory === region)
  }, [data, region])

  const nodes = useMemo(
    () =>
      scoped.filter((node) => {
        if (region === null && !includeArchived && node.archived) return false
        if (filter === 'all') return true
        return node.kind === filter
      }),
    [scoped, filter, includeArchived, region],
  )

  if (loading && !data) return <Loading label="正在读取基础设施" />
  if (!data) return <EmptyState title="无法读取基础设施" />

  const selectedRegion =
    region === null
      ? null
      : (data.regionLens.regions.find((candidate) => candidate.territoryCode === region) ?? null)
  const regionLabel = selectedRegion?.label ?? region ?? ''
  const countOf = (kind: string): number =>
    region === null
      ? (data.counts.find((entry) => entry.kind === kind)?.count ?? 0)
      : scoped.filter((node) => node.kind === kind).length
  const totalCount =
    region === null
      ? scoped.filter((node) => includeArchived || !node.archived).length
      : scoped.length

  return (
    <div className="stack" data-testid="infrastructure-view" data-region={region ?? ''}>
      {region === null ? (
        <button type="button" className="map-link" onClick={() => navigate('/')}>
          <span className="map-link-text">
            <b>全球资产</b>
            <small>
              {data.regionLens.regions.length} 个地区 · {totalCount} 项已确认对象 ·
              在「现在」的地球上按地区查看
            </small>
          </span>
          <span className="map-link-arrow" aria-hidden="true">
            ↗
          </span>
        </button>
      ) : null}

      {region !== null ? (
        <RegionBanner
          code={region}
          label={regionLabel}
          objects={selectedRegion?.objects ?? []}
          onExit={() => setRegion(null)}
        />
      ) : null}

      <button type="button" className="text-btn" onClick={() => setCreating(true)}>
        ＋ 添加对象
      </button>

      <div className="chip-row" role="tablist" aria-label="按类型筛选">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={`chip ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          全部 {totalCount}
        </button>
        {data.templates.map((template) => (
          <button
            key={template.kind}
            type="button"
            role="tab"
            aria-selected={filter === template.kind}
            className={`chip ${filter === template.kind ? 'active' : ''}`}
            onClick={() => setFilter(template.kind)}
          >
            {template.label} {countOf(template.kind)}
          </button>
        ))}
        {region === null ? (
          <label className="check">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => setIncludeArchived(event.target.checked)}
            />
            显示已归档（{data.archivedCount}）
          </label>
        ) : null}
      </div>

      {nodes.length === 0 ? (
        region === null ? (
          <EmptyState
            title="当前没有已记录的对象"
            detail="这里没有记录，不代表现实中没有这些对象。"
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                添加第一个对象
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="没有该地区的已确认对象"
            detail="这里没有记录，不代表现实中不存在；系统不会回退到未确认数据，也不会把其它地区的对象算进来。"
            action={
              <Button variant="ghost" onClick={() => setRegion(null)}>
                回到全球视角
              </Button>
            }
          />
        )
      ) : (
        <div className="table" role="table" aria-label="基础设施对象">
          <div className="table-head" role="row">
            <span role="columnheader">名称</span>
            <span role="columnheader">类型</span>
            <span role="columnheader">识别信息</span>
            <span role="columnheader">关系</span>
            <span role="columnheader">状态</span>
          </div>
          {nodes.map((node) => (
            <button
              key={node.id}
              type="button"
              role="row"
              className={`table-row ${node.archived ? 'archived' : ''}`}
              onClick={() => navigate(`/infrastructure/${node.id}`)}
            >
              <span role="cell" className="cell-name">
                <Sensitive value={node.name} />
              </span>
              <span role="cell">{kindLabel(node.kind)}</span>
              <span role="cell" className="cell-muted">
                {node.issuer ? <Sensitive value={node.issuer} /> : '—'}
                {node.last4 ? ' · ' : ''}
                {node.last4 ? <Sensitive value={`••${node.last4}`} /> : null}
              </span>
              <span role="cell">{node.dependencyCount}</span>
              <span role="cell">
                {node.archived ? (
                  <Badge tone="neutral">已归档</Badge>
                ) : (
                  <Badge tone="ok">当前</Badge>
                )}
                {node.unknownCriticalityCount > 0 ? <Badge tone="warn">关键性未知</Badge> : null}
              </span>
            </button>
          ))}
        </div>
      )}

      {creating ? <NodeCreateDialog onClose={() => setCreating(false)} /> : null}
    </div>
  )
}

const IDENTITY_SUBTYPE_LABEL: Record<string, string> = {
  phone_number: '手机号',
  email_address: '邮箱',
  other_identity: '其他身份',
}

export function NodeCreateDialog({ onClose }: { onClose: () => void }): ReactNode {
  const { runCommand, runQuery, notify } = useRuntime()
  /** 受治理词表（Canonical IDENTITY_ANCHOR_SUBTYPES），打开时自 worker 投影取，UI 不手写副本。 */
  const [subtypes, setSubtypes] = useState<string[]>([])
  const [kind, setKind] = useState('identity_anchor')
  const [name, setName] = useState('')
  const [issuer, setIssuer] = useState('')
  const [last4, setLast4] = useState('')
  const [subtype, setSubtype] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void runQuery({ type: 'get_infrastructure' }).then((result) => {
      if (!result) return
      setSubtypes(result.identityEditor.subtypes)
      setSubtype((current) =>
        current === '' ? (result.identityEditor.subtypes[0] ?? '') : current,
      )
    })
  }, [runQuery])

  const submit = async (): Promise<void> => {
    setError(null)
    if (name.trim() === '') {
      setError('请填写名称')
      return
    }
    const payload: NodeCreatePayload = {
      kind: kind as NodeCreatePayload['kind'],
      name: name.trim(),
      ...(kind === 'payment_instrument' && issuer.trim() !== '' ? { issuer: issuer.trim() } : {}),
      ...(kind === 'payment_instrument' && last4.trim() !== '' ? { last4: last4.trim() } : {}),
      ...(kind === 'identity_anchor'
        ? {
            fields: {
              // 受治理的确认结构：不再写裸 fields.subtype（spec: 裸键不是确认权威）。
              identity_anchor_profile: {
                version: 1,
                subtype,
                verification_basis_type: 'user_confirmed',
                confirmed_at: new Date().toISOString(),
                evidence_refs: ['web:manual-entry'],
                ...(subtype !== 'other_identity' && identifier.trim() !== ''
                  ? {
                      identifier: {
                        value: identifier.trim(),
                        verification_basis_type: 'user_confirmed',
                        confirmed_at: new Date().toISOString(),
                        evidence_refs: ['web:manual-entry'],
                      },
                    }
                  : {}),
              },
            },
          }
        : {}),
    }
    setBusy(true)
    const result = await runCommand({ type: 'create_node', payload })
    setBusy(false)
    if (!result) {
      setError('创建失败')
      return
    }
    notify('已添加对象', 'success')
    onClose()
  }

  return (
    <Dialog
      title="添加基础设施对象"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? '正在保存…' : '确认添加'}
          </Button>
        </>
      }
    >
      <Select
        label="类型"
        value={kind}
        onChange={setKind}
        options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
      />
      <Field
        label="名称"
        value={name}
        onChange={(event) => setName(event.target.value)}
        hint="只填你愿意记录的部分。"
      />
      {kind === 'identity_anchor' ? (
        <>
          <Select
            label="身份锚点类型（受治理确认）"
            value={subtype}
            onChange={setSubtype}
            options={subtypes.map((value) => ({
              value,
              label: IDENTITY_SUBTYPE_LABEL[value] ?? value,
            }))}
            hint="只有已确认 subtype=phone_number 的锚点才能使用「更换手机号」模板。"
          />
          {subtype !== 'other_identity' ? (
            <Field
              label={subtype === 'phone_number' ? '号码（可选）' : '邮箱（可选）'}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              hint="仅当你确认这是当前真实使用的标识时才填写；留空表示暂未记录。"
            />
          ) : null}
        </>
      ) : null}
      {kind === 'payment_instrument' ? (
        <>
          <Field
            label="发卡机构（可选）"
            value={issuer}
            onChange={(event) => setIssuer(event.target.value)}
          />
          <Field
            label="卡号后四位（可选）"
            value={last4}
            maxLength={4}
            onChange={(event) => setLast4(event.target.value)}
            hint="不要填写完整卡号；PDIG 不存储支付凭证。"
          />
        </>
      ) : null}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="form-note">
        添加对象只会写入对象本身；关系必须在下一次显式确认后才进入 Reality。
      </p>
    </Dialog>
  )
}
