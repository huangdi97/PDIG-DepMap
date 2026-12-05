/**
 * 地区视角（Region Lens）的 URL 状态。
 *
 * 铁律：
 * - 地区不是事实来源。`?region=` 只决定「把已确认实体的投影收敛到哪个地区」，
 *   它不创建 RegionFact、不改变任何对象、也不允许把未确认数据补进来。
 * - 非法/未知地区代码不猜测：读不出合法 ISO-3166 alpha-2 就当作「未设置」。
 * - 单一真源：任何写入都把地区归一化到 search 部分（hash 里的旧 query 被清掉），
 *   避免 `?region=` 与 `#/x?region=` 互相打架。
 */
import { useEffect, useState } from 'react'

const REGION_PARAM = 'region'
const REGION_EVENT = 'pdig:region-change'
const REGION_CODE = /^[A-Z]{2}$/

/** 只接受两位字母代码（大写归一化）；其它一律视为「没有地区视角」。 */
export function normalizeRegion(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const code = value.trim().toUpperCase()
  return REGION_CODE.test(code) ? code : null
}

function hashQuery(hash: string): URLSearchParams {
  const index = hash.indexOf('?')
  return new URLSearchParams(index >= 0 ? hash.slice(index + 1) : '')
}

export function readRegionParam(
  search: string = window.location.search,
  hash: string = window.location.hash,
): string | null {
  const fromSearch = new URLSearchParams(search).get(REGION_PARAM)
  if (fromSearch !== null) return normalizeRegion(fromSearch)
  return normalizeRegion(hashQuery(hash).get(REGION_PARAM))
}

/** 写入（或清除）地区视角。只改地址栏，不触发导航，不重新加载。 */
export function setRegionParam(code: string | null): void {
  const normalized = normalizeRegion(code)
  const url = new URL(window.location.href)
  if (normalized === null) url.searchParams.delete(REGION_PARAM)
  else url.searchParams.set(REGION_PARAM, normalized)
  const queryIndex = url.hash.indexOf('?')
  if (queryIndex >= 0) url.hash = url.hash.slice(0, queryIndex)
  const next = url.toString()
  if (next === window.location.href) return
  // replaceState 不产生历史记录：地区视角是视图状态，不是一次导航。
  window.history.replaceState(null, '', next)
  window.dispatchEvent(new Event(REGION_EVENT))
}

export function useRegionParam(): [string | null, (code: string | null) => void] {
  const [region, setRegion] = useState<string | null>(() => readRegionParam())
  useEffect(() => {
    const sync = (): void => setRegion(readRegionParam())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    window.addEventListener(REGION_EVENT, sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
      window.removeEventListener(REGION_EVENT, sync)
    }
  }, [])
  return [region, setRegionParam]
}

/** 地区视角的关闭动作（「回到全球」）。 */
export function clearRegionParam(): void {
  setRegionParam(null)
}
