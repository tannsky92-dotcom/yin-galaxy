import { useState } from 'react'

function ConfidenceBar({ value }) {
  const pct = Math.round(value * 100)
  const color = value >= 0.7 ? '#7dd3fc' : value >= 0.4 ? '#fbbf24' : '#94a3b8'
  return (
    <div className="flex items-center gap-2 shrink-0">
      <div className="w-16 h-1 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
      <span className="text-[11px] w-8 text-right" style={{ color }}>
        {pct}%
      </span>
    </div>
  )
}

export default function CandidatePanel({ candidates, onChange, onGenerate, onBack }) {
  const [manualTerm, setManualTerm] = useState('')
  const checkedCount = candidates.filter((c) => c.checked).length

  const toggle = (id) =>
    onChange(candidates.map((c) => (c.id === id ? { ...c, checked: !c.checked } : c)))

  const toggleAll = () => {
    const allChecked = checkedCount === candidates.length
    onChange(candidates.map((c) => ({ ...c, checked: !allChecked })))
  }

  const addManual = () => {
    const term = manualTerm.trim()
    if (!term) return
    if (candidates.some((c) => c.term === term)) {
      setManualTerm('')
      return
    }
    onChange([
      ...candidates,
      {
        id: `cand-m-${Date.now().toString(36)}`,
        term,
        confidence: 1,
        snippet: term,
        sentence: '',
        checked: true,
        manual: true,
      },
    ])
    setManualTerm('')
  }

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-2xl p-7 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">AI 候选关键词</h2>
          <button
            onClick={onBack}
            className="text-sm text-slate-400 hover:text-glow transition-colors"
          >
            ← 重新导入
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          已抽取 {candidates.length} 个候选关键词，勾选后将生成知识点卡片。
        </p>

        {/* 全选 */}
        <label className="flex items-center gap-2 text-sm text-slate-300 mb-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={checkedCount === candidates.length}
            onChange={toggleAll}
            className="w-4 h-4 accent-sky-400"
          />
          全选（已选 {checkedCount} / {candidates.length}）
        </label>

        {/* 候选列表 */}
        <div className="max-h-[42vh] overflow-y-auto space-y-2 pr-1 mb-5">
          {candidates.map((c) => (
            <label
              key={c.id}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                c.checked
                  ? 'bg-glow/[0.06] border-glow/30'
                  : 'bg-white/[0.02] border-white/10 opacity-70'
              }`}
            >
              <input
                type="checkbox"
                checked={c.checked}
                onChange={() => toggle(c.id)}
                className="w-4 h-4 mt-0.5 accent-sky-400 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-100 truncate">
                    {c.term}
                    {c.manual && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-purple-400/15 text-purple-300 border border-purple-300/30">
                        手动
                      </span>
                    )}
                    {c.galaxy && c.galaxy !== '未分类' && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-glow/10 text-glow/90 border border-glow/25">
                        {c.galaxy}
                      </span>
                    )}
                  </span>
                  <ConfidenceBar value={c.confidence} />
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed line-clamp-2">
                  {c.snippet}
                </p>
              </div>
            </label>
          ))}
        </div>

        {/* 手动添加 */}
        <div className="flex gap-2 mb-5">
          <input
            value={manualTerm}
            onChange={(e) => setManualTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addManual()}
            placeholder="手动添加关键词，回车确认…"
            className="flex-1 bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-glow/50 placeholder:text-slate-600"
          />
          <button
            onClick={addManual}
            className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-sm text-slate-200 transition-colors shrink-0"
          >
            + 添加
          </button>
        </div>

        <button
          onClick={onGenerate}
          disabled={checkedCount === 0}
          className="w-full py-3 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ✨ 生成卡片（{checkedCount} 个）并点亮星图
        </button>
      </div>
    </div>
  )
}
