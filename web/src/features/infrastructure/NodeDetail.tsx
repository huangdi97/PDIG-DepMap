import { useEffect, useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import { navigate } from '../../app/routes.ts'
import type { NodeDetailProjection } from '../../runtime/protocol.ts'
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  Loading,
  SectionHeader,
  Select,
} from '../../components/primitives/index.tsx'
import { MaskedGovernanceNote, Sensitive, useMaskedGovernance } from '../../privacy/Sensitive.tsx'
import { MaintenancePanel } from './MaintenancePanel.tsx'
import { skinFilter, LAB_SKIN_TONES, localToday, addDays, validDate } from '../../lab/model.ts'
import { useLab } from '../../lab/store.tsx'
import { CostDialog } from '../../lab/LabPages.tsx'

/** facet 展示词表（presentation only；可选值以 Core 投影 regionEditor 为准）。 */
const FACET_LABEL: Record<string, string> = {
  issuance_jurisdiction: '签发地区',
  numbering_territory: '号码归属地',
  provider_jurisdiction: '服务商辖区',
  service_market: '服务市场',
  physical_location: '常用所在地',
  user_confirmed_context: '用户确认背景',
}

const RELATION_OPTIONS = [
  { value: 'funding_source', label: 'funding_source（支付资金来源）' },
  { value: 'merchant_agreement', label: 'merchant_agreement（商户/订阅扣款）' },
  { value: 'authenticates', label: 'authenticates（用于登录验证）' },
  { value: 'recovers', label: 'recovers（用于账户恢复）' },
  { value: 'controls', label: 'controls（控制/访问该对象）' },
]

const CAPABILITY_BY_RELATION: Record<string, string> = {
  funding_source: 'payment',
  merchant_agreement: 'payment',
  authenticates: 'authentication',
  recovers: 'recovery',
  controls: 'access',
}

export function NodeDetail({ nodeId }: { nodeId: string }): ReactNode {
  const { runQuery, runCommand, revision, notify } = useRuntime()
  const { masked: maskedForGovernance, reason: maskedReason } = useMaskedGovernance()
  const [detail, setDetail] = useState<NodeDetailProjection | null>(null)
  const [loading, setLoading] = useState(true)
  const lab = useLab()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(false)
  const [regionOpen, setRegionOpen] = useState(false)
  const [identityEditOpen, setIdentityEditOpen] = useState(false)
  const [identifierAddOpen, setIdentifierAddOpen] = useState(false)
  const [groupMode, setGroupMode] = useState<'ANY' | 'ALL'>('ANY')
  const [selectedEdges, setSelectedEdges] = useState<string[]>([])

  const load = async (): Promise<void> => {
    setLoading(true)
    const result = await runQuery({ type: 'get_node_detail', id: nodeId })
    setDetail(result)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeId, revision])

  if (loading && !detail) return <Loading label="正在读取对象" />
  if (!detail) return <EmptyState title="对象不存在" detail="它可能已被归档或删除。" />

  const inactive = detail.outgoing
    .concat(detail.incoming)
    .filter((edge) => edge.state === 'retired')
  const activeIncoming = detail.incoming.filter((edge) => edge.state === 'active')

  const archive = async (): Promise<void> => {
    const result = await runCommand({
      type: 'archive_node',
      id: detail.node.id,
      archived: !detail.node.archived,
    })
    if (result) notify(detail.node.archived ? '已恢复对象' : '已归档对象', 'success')
  }

  const retire = async (id: string): Promise<void> => {
    const result = await runCommand({ type: 'retire_dependency', id })
    if (result) notify('关系已标记为已终止（历史保留）', 'success')
  }

  const createGroup = async (): Promise<void> => {
    if (selectedEdges.length < 2) {
      notify('至少选择两条已确认关系', 'error')
      return
    }
    const first = activeIncoming.find((edge) => edge.id === selectedEdges[0])
    if (!first) return
    const result = await runCommand({
      type: 'create_group',
      targetNodeId: detail.node.id,
      capability: first.capability,
      mode: groupMode,
      memberEdgeIds: selectedEdges,
    })
    if (result) {
      setSelectedEdges([])
      notify('已确认组合关系', 'success')
    }
  }

  /** 组合提案决定：接受 → DependencyGroup（Reality）；拒绝 → §11，有显著新证据才会重提。 */
  const decideGroupProposal = async (key: string, accept: boolean): Promise<void> => {
    await runCommand(
      accept ? { type: 'accept_group_proposal', key } : { type: 'reject_group_proposal', key },
    )
  }

  /**
   * criticality 决策更新：用户修正自己对已确认关系的 asserted 强度。
   * §9 语义不变（required 只能来自用户明确选择）；unknown 只产生 needs_review（INV12）。
   */
  const updateCriticality = async (
    id: string,
    criticality: 'required' | 'unknown',
  ): Promise<void> => {
    await runCommand({ type: 'update_criticality', id, criticality })
  }

  return (
    <div className="stack" data-testid="node-detail">
      {detail.node.kind === 'payment_instrument' || detail.node.kind === 'identity_anchor' ? (
        <div
          className={`card-art ${detail.node.kind === 'identity_anchor' ? 'sim' : ''}`}
          style={{ filter: skinFilter(lab.state.skins[detail.node.id]) }}
        >
          <div className="card-art-head">
            <b>
              <Sensitive value={detail.node.name} />
            </b>
            <span className="card-art-glyph" aria-hidden="true">
              {detail.node.kind === 'payment_instrument' ? '⌁' : '⏣'}
            </span>
          </div>
          <div className="card-art-num">
            <Sensitive
              value={detail.node.last4 ? `••••  ••••  ••••  ${detail.node.last4}` : null}
            />
          </div>
          <div className="card-art-foot">
            <span>{detail.node.issuer ? <Sensitive value={detail.node.issuer} /> : '未记录'}</span>
            <span>{detail.node.archived ? '已归档' : '当前'}</span>
          </div>
        </div>
      ) : (
        <div className="panel">
          <p className="object-name">
            <Sensitive value={detail.node.name} />
          </p>
          <p className="object-meta">
            {detail.node.kind}
            {detail.node.archived ? ' · 已归档' : ''}
          </p>
        </div>
      )}
      <p className="page-lede">
        {detail.node.archived ? '该对象已归档。' : '只展示已确认的关系；未记录的部分保持未知。'}
      </p>
      <div className="page-actions">
        <Button variant="primary" onClick={() => setAdding(true)}>
          添加关系
        </Button>
        <Button variant="secondary" onClick={() => setEditing(true)}>
          编辑资料
        </Button>
        <Button variant="ghost" onClick={() => void archive()}>
          {detail.node.archived ? '恢复对象' : '归档对象'}
        </Button>
      </div>

      <section className="panel">
        <h2>身份与生命周期</h2>
        <dl className="facts facts-grid">
          <div>
            <dt>名称</dt>
            <dd>
              <Sensitive value={detail.node.name} />
            </dd>
          </div>
          <div>
            <dt>类型</dt>
            <dd>{detail.node.kind}</dd>
          </div>
          <div>
            <dt>发卡/提供方</dt>
            <dd>{detail.node.issuer ? <Sensitive value={detail.node.issuer} /> : '未记录'}</dd>
          </div>
          <div>
            <dt>后四位</dt>
            <dd>{detail.node.last4 ? <Sensitive value={`••${detail.node.last4}`} /> : '未记录'}</dd>
          </div>
          <div>
            <dt>创建时间</dt>
            <dd>{detail.node.createdAt}</dd>
          </div>
          <div>
            <dt>最近更新</dt>
            <dd>{detail.node.updatedAt}</dd>
          </div>
        </dl>
        <dl className="facts facts-grid">
          <div>
            <dt>身份类型（已确认）</dt>
            <dd>
              {detail.identityProfile === null
                ? '尚未确认身份类型'
                : detail.identityProfile.subtype === 'phone_number'
                  ? '手机号'
                  : detail.identityProfile.subtype === 'email_address'
                    ? '邮箱'
                    : '其他身份'}
            </dd>
          </div>
          <div>
            <dt>已确认标识</dt>
            <dd>
              <Sensitive value={detail.identityProfile?.identifier?.value ?? null} />
            </dd>
          </div>
          <div>
            <dt>地区事实（已确认）</dt>
            <dd>
              {detail.regionFacts.length === 0
                ? '未记录地区事实'
                : detail.regionFacts
                    .map((fact) => `${fact.facet} · ${fact.territoryCode}`)
                    .join('、')}
            </dd>
          </div>
          <div>
            <dt>维护资料</dt>
            <dd>
              {detail.maintenance.version === null
                ? '未记录维护资料'
                : `${detail.maintenance.facts.length} 条已确认事实 · ${detail.maintenance.schedules.length} 个维护节点`}
            </dd>
          </div>
        </dl>
        {detail.node.kind === 'identity_anchor' ? (
          <div className="inline-actions" data-testid="identity-edit-entry">
            <Button variant="secondary" onClick={() => setIdentityEditOpen(true)}>
              修正身份类型
            </Button>
            {detail.identityProfile !== null &&
            detail.identityProfile.identifier === null &&
            (detail.identityProfile.subtype === 'phone_number' ||
              detail.identityProfile.subtype === 'email_address') ? (
              <Button variant="secondary" onClick={() => setIdentifierAddOpen(true)}>
                补录标识值
              </Button>
            ) : null}
          </div>
        ) : null}
        {detail.identityDuplicates.length > 0 ? (
          <div className="alert alert-warn" role="alert" data-testid="identity-duplicate-review">
            <strong>可能重复的身份锚点</strong>
            <p>
              以下对象的已确认标识与当前对象比较键一致（同类型，仅忽略排版差异）。
              系统不会自动合并，也不会改写任何一方的标识值 —— 请核对是否为同一个
              {detail.identityProfile?.subtype === 'email_address' ? '邮箱' : '号码'}；
              若确认多余，可归档其中一个（改值请走「退役重建」）。
            </p>
            <ul className="material-list">
              {detail.identityDuplicates.map((duplicate) => (
                <li key={duplicate.id}>
                  <button
                    type="button"
                    className="text-btn"
                    data-testid="identity-duplicate-link"
                    onClick={() => navigate(`/infrastructure/${duplicate.id}`)}
                  >
                    <Sensitive value={duplicate.name} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {identifierAddOpen && detail.node.kind === 'identity_anchor' ? (
        <IdentityIdentifierDialog
          nodeId={detail.node.id}
          subtype={detail.identityProfile?.subtype ?? 'other_identity'}
          onClose={() => setIdentifierAddOpen(false)}
        />
      ) : null}

      {identityEditOpen && detail.node.kind === 'identity_anchor' ? (
        <IdentitySubtypeDialog
          current={detail.identityProfile?.subtype ?? null}
          identifier={detail.identityProfile?.identifier?.value ?? null}
          subtypes={detail.identityEditor.subtypes}
          onClose={() => setIdentityEditOpen(false)}
          nodeId={detail.node.id}
        />
      ) : null}

      <section className="panel" data-testid="region-section">
        <SectionHeader
          title="地区"
          detail="已确认的地区事实驱动地球地区胶囊与地区视角；只记录你亲自确认的，不由号码/币种推断。"
        />
        {detail.regionFacts.length === 0 ? (
          <p className="form-note" data-testid="region-empty">
            未记录地区事实。确认后该对象会出现在地球对应地区的胶囊里。
          </p>
        ) : (
          <ul className="material-list">
            {detail.regionFacts.map((fact) => (
              <li key={fact.id}>
                <div className="material-row">
                  <span className="object-name">{FACET_LABEL[fact.facet] ?? fact.facet}</span>
                  <span className="object-meta">
                    {fact.territoryCode} · 确认于 {fact.confirmedAt.slice(0, 10)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="inline-actions">
          <Button variant="secondary" onClick={() => setRegionOpen(true)}>
            确认地区
          </Button>
        </div>
      </section>
      <section className="panel">
        <h2>已确认关系（指向此对象）</h2>
        {detail.incoming.length === 0 ? (
          <EmptyState
            title="没有记录任何指向该对象的关系"
            detail="没有记录不等于现实中不存在依赖。"
          />
        ) : (
          <ul className="rel-list">
            {detail.incoming.map((edge) => (
              <li key={edge.id} className={`rel-row ${edge.state === 'retired' ? 'retired' : ''}`}>
                <span>
                  <Sensitive value={edge.fromName} />{' '}
                  <span className="rel-verb">{edge.relation}</span>{' '}
                  <Sensitive value={edge.toName} />
                </span>
                <span className="rel-meta">
                  <Badge>{edge.capability}</Badge>
                  <Badge tone={edge.criticality === 'required' ? 'accent' : 'warn'}>
                    criticality: {edge.criticality}
                  </Badge>
                  {edge.state === 'retired' ? <Badge tone="neutral">已终止</Badge> : null}
                </span>
                <span className="rel-actions">
                  {edge.state === 'active' ? (
                    <>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          void updateCriticality(
                            edge.id,
                            edge.criticality === 'required' ? 'unknown' : 'required',
                          )
                        }
                      >
                        关键性改为 {edge.criticality === 'required' ? 'unknown' : 'required'}
                      </Button>
                      <Button variant="ghost" onClick={() => void retire(edge.id)}>
                        标记为不再有效
                      </Button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}

        {detail.groupProposals.length > 0 ? (
          <div className="group-builder" data-testid="group-proposals">
            <h3>系统检测的备用组合候选</h3>
            <p className="form-note">
              同一目标的多条支付路径可能构成备用组合。这只是机器的提议（Proposal）——
              只有你确认后才会成为现实、参与影响分析；拒绝不是永久为假。
            </p>
            <MaskedGovernanceNote reason={maskedReason} />
            {detail.groupProposals.map((proposal) => {
              const names = proposal.members
                .filter((member) => member.active)
                .map((member) => member.fromName ?? '（未知对象）')
              return (
                <div key={proposal.id} className="group-proposal" data-testid="group-proposal">
                  <p>
                    <Sensitive value={names.join(' + ')} /> → <Sensitive value={detail.node.name} />{' '}
                    <Badge>{proposal.capability}</Badge>
                    <Badge>{proposal.mode}</Badge>
                  </p>
                  <span className="proposal-actions">
                    <Button
                      variant="primary"
                      disabled={maskedForGovernance}
                      title={maskedReason ?? undefined}
                      onClick={() => void decideGroupProposal(proposal.key, true)}
                    >
                      确认为备用组合（{proposal.mode}）
                    </Button>
                    <Button
                      disabled={maskedForGovernance}
                      title={maskedReason ?? undefined}
                      onClick={() => void decideGroupProposal(proposal.key, false)}
                    >
                      拒绝候选
                    </Button>
                  </span>
                </div>
              )
            })}
          </div>
        ) : null}

        {activeIncoming.length >= 2 ? (
          <div className="group-builder">
            <h3>确认备用路径组合</h3>
            <p className="form-note">
              两条关系不等于两条独立恢复路径。只有在它们确实构成备用关系时才确认组合。
            </p>
            <MaskedGovernanceNote reason={maskedReason} />
            <ul className="group-select">
              {activeIncoming.map((edge) => (
                <li key={edge.id}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={selectedEdges.includes(edge.id)}
                      onChange={(event) => {
                        setSelectedEdges((current) =>
                          event.target.checked
                            ? [...current, edge.id]
                            : current.filter((id) => id !== edge.id),
                        )
                      }}
                    />
                    <Sensitive value={edge.fromName} />（{edge.capability}）
                  </label>
                </li>
              ))}
            </ul>
            <div className="inline-fields">
              <Select
                label="组合模式"
                value={groupMode}
                onChange={(value) => setGroupMode(value as 'ANY' | 'ALL')}
                options={[
                  { value: 'ANY', label: 'ANY（任一可用即可）' },
                  { value: 'ALL', label: 'ALL（必须同时可用）' },
                ]}
              />
              <Button
                onClick={() => void createGroup()}
                disabled={maskedForGovernance}
                title={maskedReason ?? undefined}
              >
                确认组合
              </Button>
            </div>
          </div>
        ) : null}

        {detail.groups.length > 0 ? (
          <div className="group-list">
            <h3>已确认组合</h3>
            {detail.groups.map((group) => (
              <p key={group.id} className="form-note">
                {group.capability} · {group.mode} · {group.memberEdges.length} 条关系（确认于{' '}
                {group.confirmedAt}）
              </p>
            ))}
          </div>
        ) : null}
      </section>

      <section className="panel">
        <h2>从此对象出发的关系</h2>
        {detail.outgoing.length === 0 ? (
          <EmptyState title="没有记录任何从该对象出发的关系" />
        ) : (
          <ul className="rel-list">
            {detail.outgoing.map((edge) => (
              <li key={edge.id} className={`rel-row ${edge.state === 'retired' ? 'retired' : ''}`}>
                <span>
                  <Sensitive value={edge.fromName} />{' '}
                  <span className="rel-verb">{edge.relation}</span>{' '}
                  <Sensitive value={edge.toName} />
                </span>
                <span className="rel-meta">
                  <Badge>{edge.capability}</Badge>
                  <Badge tone={edge.criticality === 'required' ? 'accent' : 'warn'}>
                    criticality: {edge.criticality}
                  </Badge>
                </span>
                <span className="rel-actions">
                  {edge.state === 'active' ? (
                    <>
                      <Button
                        variant="ghost"
                        onClick={() =>
                          void updateCriticality(
                            edge.id,
                            edge.criticality === 'required' ? 'unknown' : 'required',
                          )
                        }
                      >
                        关键性改为 {edge.criticality === 'required' ? 'unknown' : 'required'}
                      </Button>
                      <Button variant="ghost" onClick={() => void retire(edge.id)}>
                        标记为不再有效
                      </Button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        {inactive.length > 0 ? (
          <p className="form-note">
            已终止关系 {inactive.length} 条：保留在历史中，不参与影响分析。
          </p>
        ) : null}
      </section>

      <section className="panel">
        <h2>变更</h2>
        {detail.changeTemplates.length === 0 ? (
          <EmptyState
            title="此对象暂不能直接创建变更计划"
            detail={detail.changeBoundary ?? undefined}
          />
        ) : (
          <ul className="plan-list">
            {detail.changeTemplates.map((template) => (
              <li key={template.id}>
                <button
                  type="button"
                  className="plan-row"
                  onClick={() =>
                    navigate(`/change?template=${template.id}&target=${detail.node.id}`)
                  }
                >
                  <span className="plan-title">{template.title}</span>
                  <span className="plan-meta">基于真实 Core 模板创建</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {detail.plans.length > 0 ? (
          <ul className="plan-list">
            {detail.plans.map((plan) => (
              <li key={plan.id}>
                <button
                  type="button"
                  className="plan-row"
                  onClick={() => navigate(`/change/${plan.id}`)}
                >
                  <span className="plan-title">{plan.title}</span>
                  <span className="plan-meta">
                    {plan.stale ? (
                      <Badge tone="warn">需要重新分析</Badge>
                    ) : (
                      <Badge>{plan.workflowState}</Badge>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="form-note">
          变更中心只提供 Core 注册表中真实存在的模板；没有模板的对象不会生成通用假计划。
        </p>
        <Button onClick={() => navigate('/change')}>查看变更中心</Button>
      </section>

      <MaintenancePanel detail={detail} onChanged={() => void load()} />

      {detail.findings.length > 0 ? (
        <section className="panel">
          <h2>相关发现</h2>
          <ul className="finding-list">
            {detail.findings.map((finding) => (
              <li key={finding.id} className="finding-row">
                <div className="finding-head">
                  <Badge>{finding.type}</Badge>
                  <span className="finding-capability">{finding.affectedCapability}</span>
                </div>
                <p className="finding-what">{finding.what}</p>
                <p className="finding-why">{finding.why}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <h2>相关记录</h2>
        {detail.records.length === 0 ? (
          <EmptyState title="没有相关记录" detail="验证证据未记录。" />
        ) : (
          <ul className="record-list">
            {detail.records.map((record) => (
              <li key={record.id} className="record-row">
                <span className="record-title">{record.title}</span>
                <span className="record-meta">
                  发生时间：{record.occurredAt ?? '发生时间未记录'} · 记录时间：
                  {record.recordedAt ?? '未记录'} · 验证时间：
                  {record.verifiedAt ?? '验证证据未记录'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {lab.state.enabled ? (
        <LabNodeTools
          nodeId={detail.node.id}
          nodeName={detail.node.name}
          kind={detail.node.kind}
          last4={detail.node.last4}
          issuer={detail.node.issuer}
        />
      ) : (
        <section className="panel panel-quiet" data-testid="lab-entry">
          <div className="section-header">
            <div>
              <h2>实验室（未开启）</h2>
              <p className="section-detail">
                开启后可在这个对象上记录示例订阅、日程与卡面外观。数据只存本机浏览器， 不写入加密
                vault，也不参与影响判定。
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => lab.setEnabled(true)}>
            在这个对象上开启实验室
          </Button>
        </section>
      )}

      {editing ? <NodeEditDialog node={detail.node} onClose={() => setEditing(false)} /> : null}

      {regionOpen ? (
        <RegionDialog
          nodeId={detail.node.id}
          facets={detail.regionEditor.facets}
          territories={detail.regionEditor.territories}
          onClose={() => setRegionOpen(false)}
        />
      ) : null}

      {adding ? (
        <AddRelationDialog nodeId={detail.node.id} onClose={() => setAdding(false)} />
      ) : null}
    </div>
  )
}

function AddRelationDialog({
  nodeId,
  onClose,
}: {
  nodeId: string
  onClose: () => void
}): ReactNode {
  const { runQuery, runCommand, notify } = useRuntime()
  const { masked: maskedForGovernance, reason: maskedReason } = useMaskedGovernance()
  const [relation, setRelation] = useState('authenticates')
  const [direction, setDirection] = useState<'incoming' | 'outgoing'>('incoming')
  const [peerId, setPeerId] = useState('')
  const [criticality, setCriticality] = useState<'unknown' | 'required'>('unknown')
  const [nodes, setNodes] = useState<Array<{ id: string; name: string }>>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void runQuery({ type: 'get_infrastructure' }).then((result) => {
      if (!result) return
      setNodes(
        result.nodes
          .filter((node) => node.id !== nodeId && !node.archived)
          .map((node) => ({ id: node.id, name: node.name })),
      )
    })
  }, [runQuery, nodeId])

  const submit = async (): Promise<void> => {
    if (peerId === '') {
      notify('请选择关系另一端对象', 'error')
      return
    }
    setBusy(true)
    const capability = CAPABILITY_BY_RELATION[relation] ?? 'payment'
    const from = direction === 'incoming' ? peerId : nodeId
    const to = direction === 'incoming' ? nodeId : peerId
    const result = await runCommand({
      type: 'confirm_dependency',
      from,
      relation: relation as never,
      to,
      capability: capability as never,
      criticality,
    })
    setBusy(false)
    if (result) {
      notify('关系已确认为现实', 'success')
      onClose()
    }
  }

  return (
    <Dialog
      title="确认一条现实关系"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={busy || maskedForGovernance}
            title={maskedReason ?? undefined}
          >
            {busy ? '正在写入…' : '确认这条关系'}
          </Button>
        </>
      }
    >
      <p className="form-note form-note-strong">
        你即将把这条关系确认为现实。它会参与影响分析，直到你显式标记为不再有效。
      </p>
      <MaskedGovernanceNote reason={maskedReason} />
      <Select
        label="关系类型"
        value={relation}
        onChange={setRelation}
        options={RELATION_OPTIONS}
        hint="关系与 capability 由 Canonical 定义；不匹配的组合会被 Core 拒绝。"
      />
      <Select
        label="方向"
        value={direction}
        onChange={(value) => setDirection(value as 'incoming' | 'outgoing')}
        options={[
          { value: 'incoming', label: '对方对象 → 当前对象' },
          { value: 'outgoing', label: '当前对象 → 对方对象' },
        ]}
      />
      <Select
        label="另一端对象"
        value={peerId}
        onChange={setPeerId}
        options={[
          { value: '', label: '选择一个对象' },
          ...nodes.map((node) => ({ value: node.id, label: node.name, sensitive: true })),
        ]}
      />
      <Select
        label="关键性"
        value={criticality}
        onChange={(value) => setCriticality(value as 'unknown' | 'required')}
        options={[
          { value: 'unknown', label: 'unknown（默认：尚未确认是否必须处理）' },
          { value: 'required', label: 'required（我已确认这条路径必须保留）' },
        ]}
        hint="系统永远不会替你判定 required。"
      />
    </Dialog>
  )
}

/**
 * 实验室工具区（仅实验室开关开启时渲染）：
 * - 卡面/号码外观：presentation only，只存本机浏览器；
 * - 充值登记 / 完成保号：写入实验室日程与登记，不写 vault、不产生提案。
 */
type LabCostLite = {
  id: string
  name: string
  card: string
  nodeId?: string
  price: string
  currency: string
  cycle: '每周' | '每月' | '每季' | '每半年' | '每年'
  start: string
  trial?: string
  end?: string
  trash?: boolean
}

function LabNodeTools({
  nodeId,
  nodeName,
  kind,
  last4,
  issuer,
}: {
  nodeId: string
  nodeName: string
  kind: string
  last4: string | null
  issuer: string | null
}): ReactNode {
  const { state, setSkin, registerCharge, registerKeep } = useLab()
  const { notify } = useRuntime()
  const [skinOpen, setSkinOpen] = useState(false)
  const [chargeOpen, setChargeOpen] = useState(false)
  const [costDialog, setCostDialog] = useState<'new' | LabCostLite | null>(null)
  const today = localToday()
  const cardLike = kind === 'payment_instrument' || kind === 'identity_anchor'
  return (
    <section className="panel" data-testid="lab-node-tools">
      <SectionHeader2
        title="实验室"
        detail="示例数据只存本机浏览器；不写入 vault、不参与影响判定。"
      />
      {cardLike ? (
        <div className="inline-actions">
          <Button onClick={() => setSkinOpen(true)}>换外观</Button>
        </div>
      ) : null}
      <SectionHeader2
        title="订阅（实验室）"
        detail="关联到这个对象的示例订阅；只做费用预测，付款关系仍需单独确认。"
      />
      <ul className="material-list">
        {state.costs
          .filter((cost) => cost.nodeId === nodeId && !cost.trash)
          .map((cost) => (
            <li key={cost.id}>
              <button type="button" className="material-row" onClick={() => setCostDialog(cost)}>
                <span className="object-name">{cost.name}</span>
                <span className="object-meta">
                  {cost.cycle} · {cost.currency} {cost.price}
                </span>
              </button>
            </li>
          ))}
      </ul>
      <div className="inline-actions">
        <Button variant="secondary" onClick={() => setCostDialog('new')}>
          添加订阅
        </Button>
      </div>
      {kind === 'identity_anchor' ? (
        <div className="inline-actions">
          <Button variant="secondary" onClick={() => setChargeOpen(true)}>
            登记充值
          </Button>
        </div>
      ) : null}
      <p className="form-note">
        充值仅登记一次维护；余额请核对后手动编辑（实验室不读取任何真实账户）。
      </p>
      {skinOpen && cardLike ? (
        <Dialog title="选择外观（实验室）" onClose={() => setSkinOpen(false)}>
          <div className="skins">
            {LAB_SKIN_TONES.map((tone, index) => (
              <button
                key={tone}
                type="button"
                className={`skins-btn ${(state.skins[nodeId] ?? 0) === index ? 'chosen' : ''}`}
                onClick={() => setSkin(nodeId, index)}
              >
                <span
                  className={`glyph ${['pink', 'sky', 'purple', 'green', 'blue'][index]}`}
                  aria-hidden="true"
                />
                {tone}
              </button>
            ))}
          </div>
          <Button variant="primary" onClick={() => setSkinOpen(false)}>
            保存外观
          </Button>
        </Dialog>
      ) : null}
      {chargeOpen ? (
        <Dialog
          title="登记充值（实验室）"
          onClose={() => setChargeOpen(false)}
          footer={
            <Button variant="ghost" onClick={() => setChargeOpen(false)}>
              关闭
            </Button>
          }
        >
          <ChargeKeepForm
            mode="charge"
            label={nodeName}
            onSubmit={(value) => {
              registerCharge(nodeName, value)
              setChargeOpen(false)
              notify('已登记充值（实验室示例）', 'success')
            }}
          />
        </Dialog>
      ) : null}
      <KeepSection
        label={nodeName}
        dates={state.dates}
        onKeep={(date) => {
          registerKeep(nodeName, date)
          notify('已完成保号登记（实验室示例）', 'success')
        }}
        today={today}
      />
      {costDialog !== null ? (
        <CostDialog
          cost={costDialog === 'new' ? null : costDialog}
          presetNodeId={nodeId}
          onClose={() => setCostDialog(null)}
        />
      ) : null}
      <p className="form-note">
        扣款对象：{issuer !== null ? '见上方已确认信息' : '未记录'} · 尾号：
        {last4 !== null ? '见上方已确认信息' : '未记录'}（实验室不复制真实对象资料）
      </p>
    </section>
  )
}

function SectionHeader2({ title, detail }: { title: string; detail: string }): ReactNode {
  return (
    <div className="section-header">
      <div>
        <h2>{title}</h2>
        <p className="section-detail">{detail}</p>
      </div>
    </div>
  )
}

function ChargeKeepForm({
  mode,
  label,
  onSubmit,
}: {
  mode: 'charge' | 'keep'
  label: string
  onSubmit: (value: string) => void
}): ReactNode {
  const today = localToday()
  const [value, setValue] = useState(mode === 'charge' ? '' : addDays(today, 30))
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <Field
        label={mode === 'charge' ? '充值金额（示例）' : '下次保号日'}
        value={value}
        placeholder={mode === 'charge' ? '仅登记，不会发起支付' : 'YYYY-MM-DD'}
        onChange={(event) => setValue(event.target.value)}
      />
      {error !== null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button
        variant="primary"
        onClick={() => {
          if (mode === 'charge') {
            if (!/^\d{1,6}(\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
              setError('请输入有效金额')
              return
            }
            onSubmit(value)
            return
          }
          if (!validDate(value) || value <= today) {
            setError('请选择未来的日期')
            return
          }
          onSubmit(value)
        }}
      >
        {mode === 'charge' ? '确认登记' : '完成保号'}
      </Button>
      <p className="form-note">{label} · 实验室示例，仅在本机浏览器保存。</p>
    </>
  )
}

function KeepSection({
  label,
  dates,
  onKeep,
  today,
}: {
  label: string
  dates: Array<{ id: string; title: string; owner: string; date: string }>
  onKeep: (date: string) => void
  today: string
}): ReactNode {
  const [open, setOpen] = useState(false)
  const next = dates.find((item) => item.title === '号码保号' && item.owner === label)
  return (
    <div className="inline-actions">
      {next !== undefined ? (
        <span className="object-meta">下次保号：{next.date}</span>
      ) : (
        <span className="object-meta">未登记保号</span>
      )}
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {next !== undefined ? '更新保号日' : '完成保号'}
      </Button>
      {open ? (
        <Dialog title="完成保号（实验室）" onClose={() => setOpen(false)}>
          <ChargeKeepForm
            mode="keep"
            label={label}
            onSubmit={(date) => {
              onKeep(date)
              setOpen(false)
            }}
          />
        </Dialog>
      ) : null}
      <span className="object-meta">今天：{today}</span>
    </div>
  )
}

/** 确认地区：facet + territory 全部来自 Core 投影词表；写入走 set_region_fact（写后复验）。 */
const SUBTYPE_LABEL: Record<string, string> = {
  phone_number: '手机号',
  email_address: '邮箱',
  other_identity: '其他身份',
}

/** 标识值补录（spec §22 add path）：只允许向尚无 identifier 的锚点补录一次。 */
function IdentityIdentifierDialog({
  nodeId,
  subtype,
  onClose,
}: {
  nodeId: string
  subtype: string
  onClose: () => void
}): ReactNode {
  const { runCommand } = useRuntime()
  const { masked: maskedForGovernance, reason: maskedReason } = useMaskedGovernance()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (): Promise<void> => {
    setError(null)
    if (value.trim() === '') {
      setError('请填写标识值')
      return
    }
    setBusy(true)
    const result = await runCommand({ type: 'set_identity_identifier', id: nodeId, value })
    setBusy(false)
    if (result) onClose()
  }

  return (
    <Dialog
      title="补录标识值"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={busy || maskedForGovernance}
            title={maskedForGovernance ? (maskedReason ?? undefined) : undefined}
          >
            {busy ? '正在保存…' : '确认补录'}
          </Button>
        </>
      }
    >
      <Field
        label={subtype === 'email_address' ? '邮箱' : '号码'}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <MaskedGovernanceNote reason={maskedReason} />
      <p className="form-note">
        这是独立确认（§14）：确认后标识值不可就地修改；如需更正，请退役此锚点并重建。
      </p>
      {error !== null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}

/** 身份类型重确认（spec identity-anchor-subtype-v1 §21）：只改分类，标识值原样保留。 */
function IdentitySubtypeDialog({
  nodeId,
  current,
  identifier,
  subtypes,
  onClose,
}: {
  nodeId: string
  current: string | null
  identifier: string | null
  subtypes: string[]
  onClose: () => void
}): ReactNode {
  const { runCommand } = useRuntime()
  const { masked: maskedForGovernance, reason: maskedReason } = useMaskedGovernance()
  const [subtype, setSubtype] = useState(current ?? subtypes[0] ?? 'other_identity')
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    setBusy(true)
    const result = await runCommand({ type: 'set_identity_subtype', id: nodeId, subtype })
    setBusy(false)
    if (result) onClose()
  }

  return (
    <Dialog
      title="修正身份类型"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={busy || maskedForGovernance}
            title={maskedForGovernance ? (maskedReason ?? undefined) : undefined}
          >
            {busy ? '正在保存…' : '保存'}
          </Button>
        </>
      }
    >
      <MaskedGovernanceNote reason={maskedReason} />
      <Select
        label="身份类型"
        value={subtype}
        onChange={setSubtype}
        options={subtypes.map((value) => ({
          value,
          label: SUBTYPE_LABEL[value] ?? value,
        }))}
        hint="只有已确认 subtype=phone_number 的锚点才能使用「更换手机号」模板。"
      />
      <p className="form-note">
        这是分类修正：机器不会从名称或号码推断类型。已确认的标识值将原样保留（独立确认，§14）；
        若该值不属于新类型，请退役此锚点并重建。
      </p>
      {identifier !== null ? (
        <p className="form-note">
          当前标识值：
          <Sensitive value={identifier} />
        </p>
      ) : null}
    </Dialog>
  )
}

function RegionDialog({
  nodeId,
  facets,
  territories,
  onClose,
}: {
  nodeId: string
  facets: string[]
  territories: string[]
  onClose: () => void
}): ReactNode {
  const { runCommand, notify } = useRuntime()
  const [facet, setFacet] = useState(facets[0] ?? 'user_confirmed_context')
  const [territory, setTerritory] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    if (territory === '') {
      notify('请选择地区', 'error')
      return
    }
    setBusy(true)
    const result = await runCommand({
      type: 'set_region_fact',
      nodeId,
      facet,
      territoryCode: territory,
    })
    setBusy(false)
    if (result) {
      notify('已确认地区事实', 'success')
      onClose()
    }
  }

  return (
    <Dialog
      title="确认地区（受治理事实）"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={busy || territory === ''}
          >
            {busy ? '正在写入…' : '确认为已核实'}
          </Button>
        </>
      }
    >
      <p className="form-note form-note-strong">
        只在你亲自核实后确认；同一 facet 确认新地区时，旧事实会如实标记为已退休（历史保留）。
      </p>
      <Select
        label="地区侧面（facet）"
        value={facet}
        onChange={setFacet}
        options={facets.map((value) => ({ value, label: FACET_LABEL[value] ?? value }))}
      />
      <Select
        label="地区（ISO 3166）"
        value={territory}
        onChange={setTerritory}
        options={[
          { value: '', label: '请选择' },
          ...territories.map((value) => ({ value, label: value })),
        ]}
        hint="两位国家/地区码，来自 Canonical 地区词表。"
      />
    </Dialog>
  )
}

/** 编辑资料：name 必填；issuer/last4 仅支付工具（governed 词表外的字段不在此改）。 */
function NodeEditDialog({
  node,
  onClose,
}: {
  node: { id: string; name: string; kind: string; issuer: string | null; last4: string | null }
  onClose: () => void
}): ReactNode {
  const { runCommand, notify } = useRuntime()
  const isCard = node.kind === 'payment_instrument'
  const [name, setName] = useState(node.name)
  const [issuer, setIssuer] = useState(node.issuer ?? '')
  const [last4, setLast4] = useState(node.last4 ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (): Promise<void> => {
    if (name.trim() === '') {
      setError('名称不能为空')
      return
    }
    if (isCard && last4.trim() !== '' && !/^\d{4}$/.test(last4.trim())) {
      setError('卡号后四位应为 4 位数字')
      return
    }
    setBusy(true)
    const patch: {
      name: string
      issuer?: string | null
      last4?: string | null
    } = { name: name.trim() }
    if (isCard) {
      patch.issuer = issuer.trim() === '' ? null : issuer.trim()
      patch.last4 = last4.trim() === '' ? null : last4.trim()
    }
    const result = await runCommand({ type: 'update_node', id: node.id, patch })
    setBusy(false)
    if (result) {
      notify('已保存资料', 'success')
      onClose()
    }
  }

  return (
    <Dialog
      title="编辑资料"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            取消
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? '正在保存…' : '保存'}
          </Button>
        </>
      }
    >
      <Field label="名称" value={name} onChange={(event) => setName(event.target.value)} />
      {isCard ? (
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
      {error !== null ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="form-note">修改只影响这条记录的展示资料；已确认关系与地区事实不受影响。</p>
    </Dialog>
  )
}
