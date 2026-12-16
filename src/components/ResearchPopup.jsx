import { useEffect, useState } from 'react'
import { KIND_LABEL, KIND_COLOR, NEGATIVE_FIELDS } from '../lib/researchExtractor.js'

/** 文献星弹窗：查看/编辑要素卡片（无遗忘曲线，纯文献档案）。
 *  阴性结果卡片：展示结构化字段 + 可勾选的复现清单（勾选状态持久化） */
export default function ResearchPopup({ card, galaxies = [], onClose, onSave, onDelete }) {
  const isNegative = card.kind === 'negative' && card.negative
  const [draft, setDraft] = useState({
    title: card.title,
    content: card.content,
    source: card.source ?? '',
    galaxy: card.galaxy || '默认星系',
  })
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const kind = card.kind || 'paper'
  const color = KIND_COLOR[kind] || '#c084fc'

  const setField = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setDirty(true)
  }

  const save = () => {
    if (dirty) onSave(card.id, draft)
    onClose()
  }

  // 复现清单勾选：立即持久化（弹窗保持打开）
  const toggleCheck = (i) => {
    const checklist = (card.negative.checklist || []).map((c, j) =>
      j === i ? { ...c, done: !c.done } : c,
    )
    onSave(card.id, { negative: { ...card.negative, checklist } })
  }

  const checklist = card.negative?.checklist || []
  const doneCount = checklist.filter((c) => c.done).length

  const fieldCls =
    'w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-purple-300/50 resize-none'

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass w-full max-w-md p-6 animate-fade-in max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <span
            className="text-xs px-2.5 py-1 rounded-full border"
            style={{ color, borderColor: `${color}55`, background: `${color}14` }}
          >
            {kind === 'paper' ? '📄' : kind === 'negative' ? '✦' : '✧'}{' '}
            {KIND_LABEL[kind] || '文献'}
          </span>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-200 text-lg leading-none transition-colors"
          >
            ×
          </button>
        </div>

        <label className="block text-xs text-slate-500 mb-1">名称</label>
        <input
          value={draft.title}
          onChange={(e) => setField('title', e.target.value)}
          className={`${fieldCls} mb-3`}
        />

        {isNegative ? (
          <>
            {/* 结构化字段（只读展示） */}
            <div className="space-y-2.5 mb-4">
              {NEGATIVE_FIELDS.map(
                (f) =>
                  card.negative[f.key] && (
                    <div key={f.key}>
                      <label className="block text-[11px] text-red-300/70 mb-1">{f.label}</label>
                      <p className="text-xs text-slate-300 bg-black/25 border border-white/5 rounded-lg px-3 py-2 leading-relaxed whitespace-pre-wrap">
                        {card.negative[f.key]}
                      </p>
                    </div>
                  ),
              )}
            </div>

            {/* 复现清单（自动生成，可勾选） */}
            {checklist.length > 0 && (
              <div className="border-t border-white/10 pt-3 mb-4">
                <p className="text-xs text-slate-400 mb-2">
                  复现清单
                  <span className="text-slate-600 ml-1.5">
                    自动生成 · 已完成 {doneCount}/{checklist.length}
                  </span>
                </p>
                <div className="space-y-1.5">
                  {checklist.map((item, i) => (
                    <label key={i} className="flex items-start gap-2 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleCheck(i)}
                        className="w-3.5 h-3.5 mt-0.5 accent-red-500 shrink-0"
                      />
                      <span
                        className={`text-xs leading-relaxed transition-colors ${
                          item.done
                            ? 'text-slate-600 line-through'
                            : 'text-slate-300 group-hover:text-slate-100'
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <label className="block text-xs text-slate-500 mb-1">
              {kind === 'paper' ? '论文全称' : '内容'}
            </label>
            <textarea
              value={draft.content}
              onChange={(e) => setField('content', e.target.value)}
              rows={kind === 'paper' ? 2 : 4}
              className={`${fieldCls} mb-3`}
            />

            <label className="block text-xs text-slate-500 mb-1">来源</label>
            <textarea
              value={draft.source}
              onChange={(e) => setField('source', e.target.value)}
              rows={2}
              className={`${fieldCls} mb-3`}
            />
          </>
        )}

        {isNegative && (
          <p className="text-[11px] text-slate-600 mb-3 break-words">{draft.source}</p>
        )}

        <label className="block text-xs text-slate-500 mb-1">所属星系</label>
        <input
          value={draft.galaxy}
          onChange={(e) => setField('galaxy', e.target.value || '默认星系')}
          list="research-galaxy-options"
          className={`${fieldCls} mb-4`}
        />
        <datalist id="research-galaxy-options">
          {galaxies.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>

        <button
          onClick={save}
          disabled={!dirty}
          className="w-full py-2.5 rounded-xl bg-purple-400/15 border border-purple-300/40 text-purple-300 text-sm font-medium hover:bg-purple-400/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {dirty ? '保存修改' : '无修改'}
        </button>

        {onDelete && (
          <div className="border-t border-white/10 mt-4 pt-3 text-center">
            <button
              onClick={() => onDelete(card.id)}
              className="text-xs px-4 py-2 rounded-lg border border-red-400/35 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors"
            >
              🗑 删除这颗星（含其所有连线）
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
