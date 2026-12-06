import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRuntime } from '../../app/store.tsx'
import { navigate } from '../../app/routes.ts'
import type { SearchProjection, SearchResult } from '../../runtime/protocol.ts'
import { Badge } from '../../components/primitives/index.tsx'
import { SensitiveText, useMasked } from '../../privacy/Sensitive.tsx'

const TYPE_LABEL: Record<SearchResult['type'], string> = {
  node: '对象',
  plan: '变更',
  finding: '发现',
  record: '记录',
  source: '来源',
}

/**
 * 结果必须标注来源与确认状态：
 * - 只有 Reality（对象）是 confirmed；变更计划是 projection；发现是 derived；记录/来源是 evidence。
 *   这些标签直接来自 Core 的投影字段，UI 不做二次推断。
 */
const SOURCE_LABEL: Record<SearchResult['source'], string> = {
  confirmed_reality: '现实',
  change_plan: '变更计划',
  derived_finding: '派生发现',
  evidence_record: '记录证据',
  import_source: '来源元数据',
}

const CONFIRMATION_LABEL: Record<SearchResult['confirmation'], string> = {
  confirmed: '已确认现实',
  projection: '计划投影（未发生）',
  derived: '派生自已确认关系',
  evidence: '证据（不是事实）',
}

const CONFIRMATION_TONE: Record<SearchResult['confirmation'], 'ok' | 'warn' | 'neutral'> = {
  confirmed: 'ok',
  projection: 'warn',
  derived: 'neutral',
  evidence: 'neutral',
}

export function SearchOverlay({ onClose }: { onClose: () => void }): ReactNode {
  const { runQuery } = useRuntime()
  const masked = useMasked()
  const [query, setQuery] = useState('')
  const [data, setData] = useState<SearchProjection | null>(null)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (query.trim() === '') {
      setData(null)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      void runQuery({ type: 'search', query }).then((result) => {
        if (!cancelled) {
          setData(result)
          setActive(0)
        }
      })
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, runQuery])

  const results = data?.results ?? []
  const go = (result: SearchResult): void => {
    navigate(result.route)
    onClose()
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="全局搜索">
      <div className="overlay-card">
        <div className="overlay-head">
          <input
            ref={inputRef}
            className="overlay-input"
            placeholder="搜索对象、变更、发现、记录、来源"
            value={query}
            aria-label="搜索"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') onClose()
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((value) => Math.min(value + 1, Math.max(results.length - 1, 0)))
              }
              if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((value) => Math.max(value - 1, 0))
              }
              if (event.key === 'Enter') {
                const result = results[active]
                if (result) go(result)
              }
            }}
          />
          <button type="button" className="overlay-close" onClick={onClose} aria-label="关闭搜索">
            Esc
          </button>
        </div>
        <div className="overlay-body">
          {masked ? (
            <p className="form-note" data-testid="search-masked">
              隐私遮蔽已开启：搜索结果中的敏感信息已遮蔽。
            </p>
          ) : null}
          {query.trim() === '' ? (
            <p className="form-note">输入关键词开始搜索。搜索索引只在内存中，锁定后即销毁。</p>
          ) : results.length === 0 ? (
            <p className="form-note">没有匹配结果。</p>
          ) : (
            <ul className="search-list">
              {results.map((result, index) => (
                <li key={`${result.type}-${result.id}`}>
                  <button
                    type="button"
                    className={`search-row ${index === active ? 'active' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(result)}
                  >
                    <span className="search-type">
                      <Badge>{TYPE_LABEL[result.type]}</Badge>
                    </span>
                    <span className="search-title">
                      <SensitiveText value={result.title} />
                    </span>
                    <span className="search-detail">
                      <SensitiveText value={result.detail} />
                    </span>
                    <span className="search-meta">
                      <span data-testid="search-source">
                        <Badge tone="neutral">{SOURCE_LABEL[result.source]}</Badge>
                      </span>{' '}
                      <span data-testid="search-confirmation">
                        <Badge tone={CONFIRMATION_TONE[result.confirmation]}>
                          {CONFIRMATION_LABEL[result.confirmation]}
                        </Badge>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
