import { useEffect, useState } from 'react'
import {
  retention,
  retentionLevel,
  nextReviewTime,
  selfReview,
  DAY_MS,
} from '../lib/ebbinghaus.js'

const DARK_THRESHOLD = 0.35 // 暗星阈值：与待复习（due）判定一致

/**
 * 星星弹窗
 * - 暗星（保持率 < 0.35）默认进入「复习视图」：看摘要 -> 自评记住/没记住
 * - 亮星默认进入「编辑视图」：查看/编辑知识卡片
 * - 自评后进入「结果视图」：记住 -> 恢复亮度并提示下次复习时间；
 *   没记住 -> 保持暗星，可继续复习下一颗
 */
export default function StarPopup({
  card,
  nowMs,
  galaxies = [],
  paragraphs = [],
  dueRemaining = 0,
  onClose,
  onSave,
  onSelfReview,
  onNextReview,
  onDelete,
}) {
  // 打开时按亮暗决定默认视图（组件按 card.id 重挂载，初始值只需一次）
  const [view, setView] = useState(() =>
    retention(card, nowMs) < DARK_THRESHOLD ? 'review' : 'edit',
  )
  // 自评结果：{ remembered, next }，next 为自评后的卡片快照（用于展示）
  const [result, setResult] = useState(null)
  const [draft, setDraft] = useState({
    title: card.title,
    content: card.content,
    source: card.source ?? '',
    type: card.type === 'trap' ? 'trap' : 'knowledge',
    galaxy: card.galaxy || '默认星系',
    paragraph: card.paragraph || '默认段落',
  })
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const r = retention(card, nowMs)
  const level = retentionLevel(r)
  const nextAt = nextReviewTime(card) // 下次复习的毫秒时间戳
  const nextLabel = nextAt <= nowMs ? '现在' : `${((nextAt - nowMs) / DAY_MS).toFixed(1)} 天后`
  const isDark = r < DARK_THRESHOLD // 暗星：复习入口；亮星：查看卡片
  const isTrap = draft.type === 'trap'

  const setField = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setDirty(true)
  }

  const saveEdits = () => {
    if (dirty) onSave(card.id, draft)
  }

  // 自评：保存编辑 -> 记录结果（本地推算展示数据）-> 通知父级更新记忆
  const handleSelfReview = (remembered) => {
    saveEdits()
    setResult({ remembered, next: selfReview(card, nowMs, remembered) })
    onSelfReview(card.id, remembered)
  }

  const fieldCls =
    'w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-glow/50 resize-none'

  const closeBtn = (
    <button
      onClick={onClose}
      className="text-slate-500 hover:text-slate-200 text-lg leading-none transition-colors"
    >
      ×
    </button>
  )

  /* ---------- 结果视图：自评后的反馈 ---------- */
  const renderResult = () => {
    const reviewAt = nextReviewTime(result.next)
    const daysUntil = Math.max(0, (reviewAt - nowMs) / DAY_MS)
    const stillDue = retention(result.next, nowMs) < DARK_THRESHOLD
    return (
      <>
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs px-2.5 py-1 rounded-full border border-white/15 text-slate-300">
            复习反馈
          </span>
          {closeBtn}
        </div>

        <div className="text-center py-3">
          <div className="text-4xl mb-3">{result.remembered ? '✨' : '🌑'}</div>
          <h3
            className={`text-lg font-semibold mb-2 ${
              result.remembered ? 'text-glow text-slate-100' : 'text-slate-200'
            }`}
          >
            {result.remembered ? '亮度已恢复' : '记为没记住'}
          </h3>
          {result.remembered ? (
            <p className="text-sm text-slate-400 leading-relaxed">
              记忆已巩固，下次复习约在{' '}
              <span className="text-glow">{daysUntil.toFixed(1)} 天后</span>
              ，届时星星会再次变暗提醒你
            </p>
          ) : (
            <p className="text-sm text-slate-400 leading-relaxed">
              稳定度降至{' '}
              <span className="text-orange-300">{result.next.stability.toFixed(1)} 天</span>
              {stillDue ? '，这颗星保持暗星、仍在待复习列表' : '，这颗星会比原计划更早变暗'}
            </p>
          )}
        </div>

        <div className="flex gap-3 mt-4">
          {!result.remembered && stillDue && (
            <button
              onClick={() => {
                setResult(null)
                setView('review')
              }}
              className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm hover:bg-white/10 transition-colors"
            >
              再看一遍
            </button>
          )}
          {onNextReview && dueRemaining > 0 && (
            <button
              onClick={onNextReview}
              className="flex-1 py-2.5 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors"
            >
              复习下一颗暗星（{dueRemaining}）
            </button>
          )}
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm hover:bg-white/10 transition-colors"
          >
            完成
          </button>
        </div>
      </>
    )
  }

  /* ---------- 复习视图：暗星入口，看摘要并自评 ---------- */
  const renderReview = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span
            className="text-xs px-2.5 py-1 rounded-full border"
            style={{ color: level.color, borderColor: `${level.color}55` }}
          >
            🌑 复习 · {level.label}
          </span>
          {isTrap && (
            <span className="text-xs px-2.5 py-1 rounded-full border border-red-400/50 text-red-300">
              ⚠ 易错点
            </span>
          )}
        </div>
        {closeBtn}
      </div>

      <h2 className="text-xl font-semibold text-slate-100 mb-3">{card.title}</h2>

      <label className="block text-xs text-slate-500 mb-1">摘要</label>
      <div className="bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2.5 mb-3 max-h-44 overflow-y-auto text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
        {card.content}
      </div>

      {card.source && card.source.trim() !== card.content.trim() && (
        <>
          <label className="block text-xs text-slate-500 mb-1">来源段落</label>
          <div className="bg-black/25 border border-white/10 rounded-lg px-3 py-2.5 mb-3 max-h-28 overflow-y-auto text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">
            {card.source}
          </div>
        </>
      )}

      {/* 记忆数据 */}
      <div className="grid grid-cols-3 gap-2 mb-5">
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">记忆强度</p>
          <p className="text-sm font-semibold" style={{ color: level.color }}>
            {(r * 100).toFixed(0)}%
          </p>
        </div>
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">稳定度</p>
          <p className="text-sm font-semibold text-slate-200">
            {card.stability.toFixed(1)} 天
          </p>
        </div>
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">下次复习</p>
          <p className="text-sm font-semibold text-slate-200">{nextLabel}</p>
        </div>
      </div>

      {/* 自评按钮 */}
      <div className="flex gap-3">
        <button
          onClick={() => handleSelfReview(true)}
          className="flex-1 py-2.5 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors"
        >
          ✓ 记住了
        </button>
        <button
          onClick={() => handleSelfReview(false)}
          className="flex-1 py-2.5 rounded-xl bg-red-400/10 border border-red-400/35 text-red-300 text-sm font-medium hover:bg-red-400/20 transition-colors"
        >
          ✗ 没记住
        </button>
      </div>

      <div className="flex items-center justify-center gap-4 mt-3">
        <button
          onClick={() => setView('edit')}
          className="text-xs text-slate-500 hover:text-slate-300 underline underline-offset-2 transition-colors"
        >
          编辑这张卡片
        </button>
        {onDelete && (
          <button
            onClick={() => onDelete(card.id)}
            className="text-xs text-red-400/80 hover:text-red-300 underline underline-offset-2 transition-colors"
          >
            🗑 删除这颗星
          </button>
        )}
      </div>
    </>
  )

  /* ---------- 编辑视图：亮星卡片 / 暗星手动编辑 ---------- */
  const renderEdit = () => (
    <>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span
            className="text-xs px-2.5 py-1 rounded-full border"
            style={{ color: level.color, borderColor: `${level.color}55` }}
          >
            {isDark ? '🌑 复习入口' : '⭐ 知识卡片'} · {level.label}
          </span>
          {isTrap && (
            <span className="text-xs px-2.5 py-1 rounded-full border border-red-400/50 text-red-300">
              ⚠ 易错点
            </span>
          )}
        </div>
        {closeBtn}
      </div>

      {/* 可编辑字段 */}
      <label className="block text-xs text-slate-500 mb-1">名称</label>
      <input
        value={draft.title}
        onChange={(e) => setField('title', e.target.value)}
        className={`${fieldCls} mb-3`}
      />

      <label className="block text-xs text-slate-500 mb-1">摘要</label>
      <textarea
        value={draft.content}
        onChange={(e) => setField('content', e.target.value)}
        rows={3}
        className={`${fieldCls} mb-3`}
      />

      <label className="block text-xs text-slate-500 mb-1">来源段落</label>
      <textarea
        value={draft.source}
        onChange={(e) => setField('source', e.target.value)}
        rows={3}
        className={`${fieldCls} mb-3`}
      />

      <label className="block text-xs text-slate-500 mb-1">所属星系</label>
      <input
        value={draft.galaxy}
        onChange={(e) => setField('galaxy', e.target.value || '默认星系')}
        list="galaxy-options"
        placeholder="默认星系"
        className={`${fieldCls} mb-3`}
      />
      <datalist id="galaxy-options">
        {galaxies.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      <label className="block text-xs text-slate-500 mb-1">所属段落</label>
      <input
        value={draft.paragraph}
        onChange={(e) => setField('paragraph', e.target.value || '默认段落')}
        list="paragraph-options"
        placeholder="默认段落"
        className={`${fieldCls} mb-3`}
      />
      <datalist id="paragraph-options">
        {paragraphs.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* 类型切换：知识点 / 易错点（trap 红色发光） */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs text-slate-500">类型</span>
        <button
          onClick={() => setField('type', 'knowledge')}
          className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
            !isTrap
              ? 'bg-glow/15 border-glow/40 text-glow'
              : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
          }`}
        >
          知识点
        </button>
        <button
          onClick={() => setField('type', 'trap')}
          className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
            isTrap
              ? 'bg-red-400/15 border-red-400/45 text-red-300'
              : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
          }`}
        >
          易错点
        </button>
      </div>

      {/* 记忆数据 */}
      <div className="grid grid-cols-3 gap-2 mb-5">
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">记忆强度</p>
          <p className="text-sm font-semibold" style={{ color: level.color }}>
            {(r * 100).toFixed(0)}%
          </p>
        </div>
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">稳定度</p>
          <p className="text-sm font-semibold text-slate-200">
            {card.stability.toFixed(1)} 天
          </p>
        </div>
        <div className="bg-white/[0.04] rounded-lg p-2.5 text-center">
          <p className="text-[10px] text-slate-500 mb-0.5">下次复习</p>
          <p className="text-sm font-semibold text-slate-200">{nextLabel}</p>
        </div>
      </div>

      {/* 自评按钮 */}
      <div className="flex gap-3">
        <button
          onClick={() => handleSelfReview(true)}
          className="flex-1 py-2.5 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors"
        >
          ✓ 记住了
        </button>
        <button
          onClick={() => handleSelfReview(false)}
          className="flex-1 py-2.5 rounded-xl bg-red-400/10 border border-red-400/35 text-red-300 text-sm font-medium hover:bg-red-400/20 transition-colors"
        >
          ✗ 没记住
        </button>
      </div>

      {dirty && (
        <p className="text-[11px] text-slate-500 mt-3 text-center">
          字段已修改，点击自评按钮或{' '}
          <button onClick={saveEdits} className="text-glow underline underline-offset-2">
            仅保存
          </button>{' '}
          生效
        </p>
      )}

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
    </>
  )

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass w-full max-w-md p-6 animate-fade-in max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {result ? renderResult() : view === 'review' ? renderReview() : renderEdit()}
      </div>
    </div>
  )
}
