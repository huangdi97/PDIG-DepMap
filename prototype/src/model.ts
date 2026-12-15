export type Item = {
  id: string
  type: string
  name: string
  region: string
  sub: string
  skin?: number
  extra?: Record<string, string>
  trash?: boolean
}
export type Edge = {
  from: string
  to: string
  kind: string
  mode: '必需' | '待核对' | '任一可用'
  purpose: string
}
export type EventRow = { id: string; title: string; owner: string; date: string; done?: boolean }
export type Cost = {
  id: string
  card: string
  name: string
  price: string
  currency: string
  cycle: string
  start: string
  trial?: string
  end?: string
}
export type Plan = {
  id: string
  title: string
  ids: string[]
  steps: string[]
  state: number[]
  closed?: boolean
}
export const today = '2026-12-15'
export const regions = ['中国大陆', '中国香港', '日本']
export const types = ['银行卡', '手机号', '账户', '邮箱', '设备', '服务']
export const objects: Item[] = [
  {
    id: 'cm',
    name: '招商银行',
    type: '银行卡',
    sub: '信用卡 · 6289',
    region: regions[0],
    skin: 0,
    extra: {
      昵称: '日常消费卡',
      有效期: '2027 年 01 月',
      账单日: '每月 8 日',
      还款日: '每月 18 日',
      年费核对: '2027-01-05',
      账单别名: '招行信用卡(6289)',
    },
  },
  {
    id: 'ic',
    name: '工商银行',
    type: '银行卡',
    sub: '储蓄卡 · 1056',
    region: regions[0],
    skin: 1,
    extra: { 昵称: '工资卡', 有效期: '2030 年 05 月' },
  },
  {
    id: 'hs',
    name: '汇丰银行',
    type: '银行卡',
    sub: '信用卡 · 3701',
    region: regions[1],
    skin: 2,
    extra: { 昵称: '境外订阅卡', 还款日: '每月 23 日' },
  },
  {
    id: 'su',
    name: '三井住友银行',
    type: '银行卡',
    sub: '储蓄卡 · 9203',
    region: regions[2],
    skin: 3,
  },
  {
    id: 'ch',
    name: '中国移动',
    type: '手机号',
    sub: '+86 138 •••• 3068',
    region: regions[0],
    skin: 1,
    extra: {
      用途: '主号码',
      卡类型: '实体 SIM',
      设备: 'iPhone 16 Pro',
      槽位: 'SIM 1',
      套餐: '畅享 30 GB',
      月租: 'CNY 58.00',
      余额: 'CNY 126.50',
      下次保号: '2027-01-15',
    },
  },
  {
    id: 'hk',
    name: '中国移动香港',
    type: '手机号',
    sub: '+852 •••• 8492',
    region: regions[1],
    skin: 3,
    extra: {
      用途: '境外验证',
      卡类型: 'eSIM',
      设备: 'iPhone 16 Pro',
      槽位: 'eSIM 1',
      套餐: '保号基础套餐',
      月租: 'HKD 18.00',
      余额: 'HKD 42.00',
      下次保号: '2026-12-16',
    },
  },
  {
    id: 'jp',
    name: 'SoftBank',
    type: '手机号',
    sub: '+81 90 •••• 2819',
    region: regions[2],
    skin: 2,
    extra: {
      卡类型: 'eSIM',
      设备: 'Pixel 10',
      槽位: 'eSIM 1',
      激活截止: '2026-12-29',
      套餐: '旅行流量 10 GB',
      余额: 'JPY 2200',
    },
  },
  { id: 'wx', name: '微信', type: '账户', sub: '个人账户', region: regions[0] },
  { id: 'ali', name: '支付宝', type: '账户', sub: '日常支付', region: regions[0] },
  { id: 'apple', name: 'Apple 账户', type: '账户', sub: '设备与云服务', region: regions[1] },
  { id: 'pay', name: 'PayPay', type: '账户', sub: '旅行支付', region: regions[2] },
  { id: 'mail', name: '个人邮箱', type: '邮箱', sub: 'k•••@outlook.com', region: regions[0] },
  { id: 'gmail', name: '备用邮箱', type: '邮箱', sub: 'm•••@gmail.com', region: regions[1] },
  { id: 'iphone', name: 'iPhone 16 Pro', type: '设备', sub: '主力设备', region: regions[0] },
  { id: 'pixel', name: 'Pixel 10', type: '设备', sub: '旅行备用机', region: regions[2] },
  { id: 'cloud', name: 'iCloud+', type: '服务', sub: '200 GB 云存储', region: regions[1] },
  { id: 'music', name: '网易云音乐', type: '服务', sub: '黑胶 VIP', region: regions[0] },
  { id: 'video', name: '腾讯视频', type: '服务', sub: '超级影视 VIP', region: regions[0] },
  { id: 'metro', name: '交通出行', type: '服务', sub: '乘车自动扣款', region: regions[0] },
  { id: 'drive', name: '百度网盘', type: '服务', sub: '年度超级会员', region: regions[0] },
  { id: 'tv', name: 'Netflix', type: '服务', sub: '标准套餐', region: regions[2] },
]
export const edge = (
  from: string,
  to: string,
  kind = '支付',
  mode: Edge['mode'] = '必需',
  purpose = '直接扣款',
): Edge => ({ from, to, kind, mode, purpose })
export const links = [
  edge('cm', 'wx', '支付', '必需', '钱包资金来源'),
  edge('wx', 'music', '支付', '必需', '自动续费'),
  edge('cm', 'video', '支付', '待核对', '自动续费'),
  edge('cm', 'metro', '支付', '任一可用'),
  edge('ic', 'metro', '支付', '任一可用'),
  edge('ic', 'ali', '支付', '必需', '钱包资金来源'),
  edge('ali', 'drive', '支付', '必需', '自动续费'),
  edge('hs', 'apple', '支付', '必需', '付款方式'),
  edge('apple', 'cloud', '支付', '必需', '自动续费'),
  edge('su', 'pay'),
  edge('su', 'tv'),
  edge('ch', 'wx', '验证', '必需', '登录验证'),
  edge('ch', 'ali', '找回', '任一可用', '找回密码'),
  edge('mail', 'ali', '找回', '任一可用', '找回密码'),
  edge('ch', 'cm', '通知', '待核对', '银行预留'),
  edge('ch', 'mail', '找回', '必需', '找回密码'),
  edge('hk', 'apple', '找回', '任一可用', '找回密码'),
  edge('gmail', 'apple', '找回', '任一可用', '找回密码'),
  edge('hk', 'hs', '验证', '必需', '银行预留'),
  edge('jp', 'pay', '验证', '必需', '登录验证'),
  edge('iphone', 'wx', '验证', '待核对', '常用设备'),
  edge('iphone', 'apple', '验证', '必需', '受信设备'),
]
export const initialCosts: Cost[] = [
  {
    id: '1',
    name: '网易云音乐',
    price: '18',
    currency: 'CNY',
    cycle: '每月',
    start: '2026-07-17',
    card: 'cm',
  },
  {
    id: '2',
    name: '腾讯视频',
    price: '30',
    currency: 'CNY',
    cycle: '每月',
    start: '2026-12-22',
    trial: '2026-12-21',
    card: 'cm',
  },
  {
    id: '3',
    name: 'iCloud+',
    price: '23',
    currency: 'HKD',
    cycle: '每月',
    start: '2026-05-20',
    card: 'hs',
  },
  {
    id: '4',
    name: 'Netflix',
    price: '1590',
    currency: 'JPY',
    cycle: '每月',
    start: '2026-10-26',
    card: 'su',
  },
  {
    id: '5',
    name: '百度网盘',
    price: '198',
    currency: 'CNY',
    cycle: '每年',
    start: '2026-01-24',
    card: 'ic',
  },
]
export const initialDates: EventRow[] = [
  { id: 'd1', owner: 'hk', date: '2026-12-16', title: '号码保号' },
  { id: 'd2', owner: 'cm', date: '2026-12-18', title: '信用卡还款' },
  { id: 'd3', owner: 'jp', date: '2026-12-29', title: 'eSIM 激活截止' },
  { id: 'd4', owner: 'cm', date: '2027-01-05', title: '年费核对' },
  { id: 'd5', owner: 'ch', date: '2027-01-15', title: '号码保号' },
  { id: 'd6', owner: 'hs', date: '2026-12-23', title: '信用卡还款' },
]
export const initialPlans: Plan[] = [
  {
    id: 'p1',
    title: '更换招商银行信用卡',
    ids: ['cm'],
    steps: [
      '确认新卡已激活',
      '更新微信的资金来源',
      '验证网易云音乐的扣费方式',
      '核对腾讯视频自动续费',
      '检查交通出行备用卡',
      '确认旧卡已无待处理事项',
    ],
    state: [2, 2, 0, 0, 0, 0],
  },
]
export const fmt = (n: number) => String(n).padStart(2, '0')
export function monthAt(n: number) {
  return new Date(Date.UTC(2026, 11 + n, 1)).toISOString().slice(0, 7)
}
export function schedule(c: Cost, month: string) {
  const [y, m] = month.split('-').map(Number),
    [a, b, d] = c.start.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const step: Record<string, number> = { 每月: 1, 每季: 3, 每半年: 6, 每年: 12 }
  const diff = 12 * (y - a) + m - b
  const result: string[] = []
  for (let i = 1; i <= days; i++) {
    const date = month + '-' + fmt(i)
    if (date < c.start || (c.end && date > c.end)) continue
    if (
      c.cycle === '每周'
        ? (Date.parse(date) - Date.parse(c.start)) % 604800000 === 0
        : diff % step[c.cycle] === 0 && i === Math.min(days, d)
    )
      result.push(date)
  }
  return result
}
export function costsByMonth(costs: Cost[], month: string) {
  return costs
    .flatMap((c) => schedule(c, month).map((date) => ({ ...c, date })))
    .sort((a, b) => a.date.localeCompare(b.date))
}
export function validDate(s: string) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  )
}
export const uid = () => Math.random().toString(36).slice(2)
export function simulate(edges: Edge[], seeds: string[], capabilities: string[]) {
  const result: { id: string; kind: string; status: string; why: string; sources: string[] }[] = []
  for (const kind of capabilities) {
    const subset = edges.filter((e) => e.kind === kind)
    const targets = [...new Set(subset.map((e) => e.to))].filter((id) => !seeds.includes(id))
    const gone = new Set(seeds)
    function info(id: string) {
      const incoming = subset.filter((e) => e.to === id),
        lost = incoming.filter((e) => gone.has(e.from)),
        group = incoming.filter((e) => e.mode === '任一可用')
      const all = group.length > 1 && group.every((e) => gone.has(e.from))
      const fail = lost.some((e) => e.mode === '必需') || all
      return { fail, all, lost, group }
    }
    let changed = true
    while (changed) {
      changed = false
      for (const id of targets)
        if (!gone.has(id) && info(id).fail) {
          gone.add(id)
          changed = true
        }
    }
    for (const id of targets) {
      const { fail, all, lost, group } = info(id)
      if (!lost.length) continue
      const backup =
        group.length > 1 &&
        lost.some((e) => e.mode === '任一可用') &&
        group.some((e) => !gone.has(e.from)) &&
        !lost.some((e) => e.mode === '待核对')
      result.push({
        id,
        kind,
        status: fail ? '必须处理' : backup ? '仍有备用' : '需要核对',
        sources: lost.map((e) => e.from),
        why: all
          ? '已确认的备用组中，所有来源都被停用。'
          : fail
            ? '已确认的必需来源在本次模拟中不可用。'
            : backup
              ? '同组仍有未停用的来源，请在实际变更前验证。'
              : '已确认存在关联，是否必需还没有核实。',
      })
    }
  }
  return result.sort(
    (a, b) =>
      ['必须处理', '需要核对', '仍有备用'].indexOf(a.status) -
      ['必须处理', '需要核对', '仍有备用'].indexOf(b.status),
  )
}
export function routes(edges: Edge[], id: string, reverse: boolean) {
  const out: string[][] = []
  function walk(path: string[]) {
    if (out.length >= 80) return
    const next = edges
      .filter((e) => e.kind === '支付' && (reverse ? e.to : e.from) === path.at(-1))
      .map((e) => (reverse ? e.from : e.to))
      .filter((x) => !path.includes(x))
    if (path.length >= 12 || !next.length) {
      if (path.length > 1) out.push(reverse ? [...path].reverse() : path)
      return
    }
    next.forEach((x) => walk([...path, x]))
  }
  walk([id])
  return out
}
