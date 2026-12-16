import { useMemo, useState } from 'react'

/** 搜索框：匹配名称/摘要/来源段落，回车定位第一个结果 */
export default function SearchBar({ cards, onLocate }) {
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return cards
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.content.toLowerCase().includes(q) ||
          (c.source || '').toLowerCase().includes(q),
      )
      .slice(0, 8)
  }, [query, cards])

  return (
    <div className="absolute top-14 left-1/2 -translate-x-1/2 w-[min(90%,460px)] z-20">
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm pointer-events-none">
          ⌕
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length > 0) onLocate(results[0].id)
          }}
          placeholder="搜索知识点：名称 / 摘要 / 来源段落…"
          className="w-full glass !rounded-xl pl-9 pr-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-glow/50 placeholder:text-slate-600 transition-all"
        />
      </div>

      {focused && query.trim() && (
        <div className="glass mt-2 max-h-64 overflow-y-auto animate-fade-in">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-xs text-slate-500">无匹配知识点</p>
          ) : (
            results.map((c) => (
              <button
                key={c.id}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onLocate(c.id)}
                className="w-full text-left px-4 py-2.5 hover:bg-glow/10 transition-colors border-b border-white/5 last:border-0"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-200 truncate">{c.title}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-500 shrink-0">
                    {c.galaxy || '默认星系'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 truncate mt-0.5">{c.content}</p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
