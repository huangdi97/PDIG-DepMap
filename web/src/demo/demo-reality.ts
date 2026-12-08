/**
 * Demo / Sample Reality —— 完全 synthetic，绝不写入生产 vault（§21）。
 *
 * 全部通过真实 Core command 建立（不是伪造 projection），数据本身是示例：
 * 手机号/邮箱使用 reserved 示例域 / 000 号段，卡号只保留 last4=0000。
 *
 * Canonical 纪律：
 * - 身份 subtype 只写受治理的 `identity_anchor_profile`，不再写裸 `fields.subtype`。
 * - 地区只写受治理的 `region_facts`（confirmed + user_confirmed），不从号码区号/币种推断。
 * - 维护资料只写受治理的 `maintenance_profile` 事实，`last_completed_at` 只在真实动作后存在。
 */
import type { WebCommand } from '../runtime/protocol.ts'

type CommandRunner = (command: WebCommand) => Promise<unknown>

async function run(runner: CommandRunner, command: WebCommand): Promise<string> {
  const result = (await runner(command)) as { id: string }
  return result.id
}

const CONFIRMED_AT = '2026-10-10T00:00:00Z'

function identityProfile(subtype: 'phone_number' | 'email_address', identifier?: string) {
  const profile: Record<string, unknown> = {
    version: 1,
    subtype,
    verification_basis_type: 'user_confirmed',
    confirmed_at: CONFIRMED_AT,
    evidence_refs: ['demo:manual-entry'],
  }
  if (identifier !== undefined) {
    profile['identifier'] = {
      value: identifier,
      verification_basis_type: 'user_confirmed',
      confirmed_at: CONFIRMED_AT,
      evidence_refs: ['demo:manual-entry'],
    }
  }
  return profile
}

function regionFacts(entries: Array<{ facet: string; territory: string; id: string }>) {
  return {
    version: 1,
    items: entries.map((entry) => ({
      id: entry.id,
      facet: entry.facet,
      territory_code: entry.territory,
      state: 'confirmed',
      verification_basis_type: 'user_confirmed',
      confirmed_at: CONFIRMED_AT,
    })),
  }
}

export const DEMO_REALITY = {
  async seed(runner: CommandRunner): Promise<void> {
    const phone = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'identity_anchor',
        name: '示例主号码',
        templateId: 'identity_anchor',
        fields: {
          sample: true,
          identity_anchor_profile: identityProfile('phone_number', '+852 0000 0001'),
          region_facts: regionFacts([
            { id: 'rf-phone-numbering', facet: 'numbering_territory', territory: 'HK' },
            { id: 'rf-phone-market', facet: 'service_market', territory: 'HK' },
          ]),
          maintenance_profile: {
            version: 1,
            facts: [
              {
                id: 'maintenance:fact:number_plan_cost',
                kind: 'number_plan_cost',
                value_type: 'decimal_string',
                value: '68',
                state: 'confirmed',
                verification_basis_type: 'user_confirmed',
                confirmed_at: CONFIRMED_AT,
              },
              {
                id: 'maintenance:fact:number_plan_currency',
                kind: 'number_plan_currency',
                value_type: 'currency_code',
                value: 'HKD',
                state: 'confirmed',
                verification_basis_type: 'user_confirmed',
                confirmed_at: CONFIRMED_AT,
              },
            ],
            schedules: [
              {
                id: 'maintenance:schedule:number_keep_alive',
                kind: 'number_keep_alive',
                state: 'active',
                cadence: { kind: 'interval_days', value: '180' },
                last_completed_at: '2026-09-01T00:00:00Z',
              },
            ],
          },
        },
      },
    })
    const backline = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'identity_anchor',
        name: '示例保号号码',
        templateId: 'identity_anchor',
        fields: {
          sample: true,
          identity_anchor_profile: identityProfile('phone_number', '+86 000 0000 0002'),
          region_facts: regionFacts([
            { id: 'rf-backline-numbering', facet: 'numbering_territory', territory: 'CN' },
          ]),
        },
      },
    })
    const email = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'identity_anchor',
        name: '示例备用邮箱',
        templateId: 'identity_anchor',
        fields: {
          sample: true,
          identity_anchor_profile: identityProfile('email_address', 'sample@example.invalid'),
          region_facts: regionFacts([
            { id: 'rf-email-provider', facet: 'provider_jurisdiction', territory: 'US' },
          ]),
        },
      },
    })
    const card = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'payment_instrument',
        name: '示例银行卡',
        issuer: '示例银行',
        last4: '0000',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-card-issuance', facet: 'issuance_jurisdiction', territory: 'HK' },
          ]),
          maintenance_profile: {
            version: 1,
            facts: [
              {
                id: 'maintenance:fact:card_billing_day',
                kind: 'card_billing_day',
                value_type: 'integer',
                value: 12,
                state: 'confirmed',
                verification_basis_type: 'user_confirmed',
                confirmed_at: CONFIRMED_AT,
              },
              {
                id: 'maintenance:fact:card_annual_fee_currency',
                kind: 'card_annual_fee_currency',
                value_type: 'currency_code',
                value: 'HKD',
                state: 'confirmed',
                verification_basis_type: 'user_confirmed',
                confirmed_at: CONFIRMED_AT,
              },
            ],
            schedules: [
              {
                id: 'maintenance:schedule:card_annual_fee_checkpoint',
                kind: 'card_annual_fee_checkpoint',
                state: 'active',
                cadence: { kind: 'yearly_month_day', value: '2027-03-01' },
                next_due_at: '2027-03-01T00:00:00Z',
              },
            ],
          },
        },
      },
    })
    const card2 = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'payment_instrument',
        name: '示例备用卡',
        issuer: '示例第二银行',
        last4: '0001',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-card2-issuance', facet: 'issuance_jurisdiction', territory: 'GB' },
          ]),
        },
      },
    })
    const account = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'account',
        name: '示例云账户',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-account-market', facet: 'service_market', territory: 'US' },
          ]),
        },
      },
    })
    const device = await run(runner, {
      type: 'create_node',
      payload: { kind: 'device', name: '示例手机设备', fields: { sample: true } },
    })
    const service = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'service',
        name: '示例视频服务',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-service-market', facet: 'service_market', territory: 'US' },
          ]),
        },
      },
    })
    const membership = await run(runner, {
      type: 'create_node',
      payload: { kind: 'membership', name: '示例会员', fields: { sample: true } },
    })

    await runner({
      type: 'confirm_dependency',
      from: phone,
      relation: 'authenticates',
      to: account,
      capability: 'authentication',
      criticality: 'required',
    })
    await runner({
      type: 'confirm_dependency',
      from: email,
      relation: 'recovers',
      to: account,
      capability: 'recovery',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: card,
      relation: 'funding_source',
      to: account,
      capability: 'payment',
      criticality: 'required',
    })
    await runner({
      type: 'confirm_dependency',
      from: card2,
      relation: 'funding_source',
      to: account,
      capability: 'payment',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: device,
      relation: 'authenticates',
      to: account,
      capability: 'authentication',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: account,
      relation: 'merchant_agreement',
      to: service,
      capability: 'payment',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: account,
      relation: 'merchant_agreement',
      to: membership,
      capability: 'payment',
      criticality: 'unknown',
    })

    // 境外对象：让地球上有真实的跨地区关系可看。
    // 注意：HK/CN/US/GB 的已确认对象数保持不变（既有断言依赖它们）。
    const sgPhone = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'identity_anchor',
        name: '示例新加坡号码',
        templateId: 'identity_anchor',
        fields: {
          sample: true,
          identity_anchor_profile: identityProfile('phone_number', '+65 0000 0003'),
          region_facts: regionFacts([
            { id: 'rf-sg-numbering', facet: 'numbering_territory', territory: 'SG' },
          ]),
        },
      },
    })
    const sgAccount = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'account',
        name: '示例新加坡账户',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-sg-account-market', facet: 'service_market', territory: 'SG' },
          ]),
        },
      },
    })
    const sgService = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'service',
        name: '示例新加坡云服务',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-sg-service-market', facet: 'service_market', territory: 'SG' },
          ]),
        },
      },
    })
    const moCard = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'payment_instrument',
        name: '示例澳门预付卡',
        issuer: '示例预付卡',
        last4: '0000',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-mo-card-issuance', facet: 'issuance_jurisdiction', territory: 'MO' },
          ]),
        },
      },
    })

    // 跨地区连线：HK→SG、MO→SG、SG→US（同地区关系不产生连线）。
    await runner({
      type: 'confirm_dependency',
      from: card,
      relation: 'funding_source',
      to: sgAccount,
      capability: 'payment',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: moCard,
      relation: 'funding_source',
      to: sgAccount,
      capability: 'payment',
      criticality: 'required',
    })
    await runner({
      type: 'confirm_dependency',
      from: sgAccount,
      relation: 'merchant_agreement',
      to: service,
      capability: 'payment',
      criticality: 'unknown',
    })
    await runner({
      type: 'confirm_dependency',
      from: sgPhone,
      relation: 'authenticates',
      to: sgAccount,
      capability: 'authentication',
      criticality: 'required',
    })
    void sgService

    const plan = await run(runner, {
      type: 'create_plan',
      templateId: 'replace_phone_number',
      inputs: { targetPhoneAnchorId: phone },
    })
    // 示例现实开箱就带一份**真的算过**的影响分析：走的是 Core 的 analyze_plan，
    // 不是界面里的假数字。没有这一步，计划页只会显示"未分析"。
    await runner({ type: 'analyze_plan', planId: plan })

    // 让「done ≠ verified」在 demo 里看得见：
    // - 第 1 步是纯准备动作（模板里 verification: null），完成也不需要验证；
    // - 第 2 步「添加新手机号并迁移关键账户」完成后必须独立验证 —— 只标完成、不做验证，
    //   于是"待验证变更"从 0 变 1，计划 readiness 变 blocked。
    await runner({ type: 'complete_action', planId: plan, actionId: 'rpn-prepare-1' })
    await runner({ type: 'complete_action', planId: plan, actionId: 'rpn-change-1' })

    // 第二个计划：银行卡即将到期（带 effectiveDate）。它让「即将到来 / 时间线」也有真实内容，
    // 而不是只有一条空着的模板。effectiveDate 是已确认的到期日，不是机器猜的。
    const expiryPlan = await run(runner, {
      type: 'create_plan',
      templateId: 'expiring_payment_card',
      inputs: { targetPaymentInstrumentId: card, effectiveDate: '2026-12-20' },
    })
    await runner({ type: 'analyze_plan', planId: expiryPlan })

    // 第三个计划：一张**没有任何已确认依赖**的卡 —— 影响为空，所以可以真的走完并结束。
    // 「已结束的变更」不是硬塞一个 completed 状态，而是把动作做完、验证通过、再 transition。
    const idleCard = await run(runner, {
      type: 'create_node',
      payload: {
        kind: 'payment_instrument',
        name: '示例闲置卡（无绑定）',
        issuer: '示例银行',
        last4: '0000',
        fields: {
          sample: true,
          region_facts: regionFacts([
            { id: 'rf-idle-card-issuance', facet: 'issuance_jurisdiction', territory: 'MO' },
          ]),
        },
      },
    })
    const closePlan = await run(runner, {
      type: 'create_plan',
      templateId: 'close_payment_instrument',
      inputs: { targetPaymentInstrumentId: idleCard },
    })
    await runner({ type: 'analyze_plan', planId: closePlan })
    // 合法迁移链：draft → in_progress → verifying → completed（终态不可迁出）。
    await runner({ type: 'transition_plan', planId: closePlan, state: 'in_progress' })
    for (const step of ['prepare-1', 'change-1', 'verify-1']) {
      const actionId = `close_payment_instrument-${step}`
      await runner({ type: 'complete_action', planId: closePlan, actionId })
      // 第 1 步在模板里 verification: null（纯准备动作），不需要验证。
      if (step !== 'prepare-1') {
        await runner({ type: 'verify_action', planId: closePlan, actionId })
      }
    }
    await runner({ type: 'transition_plan', planId: closePlan, state: 'verifying' })
    await runner({ type: 'transition_plan', planId: closePlan, state: 'completed' })

    // 一次真实的示例导入：合成 CSV（synthetic，不是真实账单），走 Core 的 import_file。
    // 商户必须由用户显式解析（Parser 不猜商户对应哪个节点），最后收口；
    // 观测只在内存里，落盘的只有提案与指纹 —— Evidence ≠ Transaction History。
    const csv = [
      'date,amount,description,counterparty,method',
      '2026-08-02,-42.00,订阅扣款,示例视频服务,示例银行卡',
      '2026-09-02,-42.00,订阅扣款,示例视频服务,示例银行卡',
      '2026-10-02,-42.00,订阅扣款,示例视频服务,示例银行卡',
      '2026-11-02,-42.00,订阅扣款,示例视频服务,示例银行卡',
      '2026-09-04,-18.50,自动续费,示例会员,示例银行卡',
      '2026-10-04,-18.50,自动续费,示例会员,示例银行卡',
      '2026-11-04,-18.50,自动续费,示例会员,示例银行卡',
    ].join('\n')
    const encoded = new TextEncoder().encode(csv)
    let binary = ''
    for (const byte of encoded) binary += String.fromCharCode(byte)
    await runner({
      type: 'import_file',
      fileName: 'sample-statement-2026-11.csv',
      dataBase64: btoa(binary),
      adapterId: 'generic_csv',
      accountNodeId: account,
      mapping: {
        columns: {
          dateTime: 'date',
          amount: 'amount',
          description: 'description',
          counterparty: 'counterparty',
          paymentMethod: 'method',
        },
        options: {
          delimiter: ',',
          encoding: 'utf-8',
          dateFormats: ['YYYY-MM-DD'],
          decimalSeparator: '.',
          amountSignMode: 'signed',
          hasHeaderRow: true,
          positiveDirection: 'in',
        },
      },
    })
    await runner({ type: 'resolve_merchant', merchantRaw: '示例视频服务', nodeId: service })
    await runner({ type: 'resolve_merchant', merchantRaw: '示例会员', nodeId: membership })
    await runner({ type: 'finalize_import' })
    void backline
  },
}
