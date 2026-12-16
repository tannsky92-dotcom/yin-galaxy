import { useEffect } from 'react'
import {
  linkTypeOf,
  linkKeyOfId,
  LINK_WIDTH_MIN,
  LINK_WIDTH_MAX,
} from '../lib/galaxy.js'

/**
 * 选中连线的悬浮编辑面板：
 * - 展示这根线连接的两个节点名
 * - 滑块 0.4~3 实时调整这条 link 的 width（立即重绘，不刷新页面）
 * - 删除按钮；ESC / × 关闭
 */
export default function LinkEditPanel({ link, nameOf, onChangeWidth, onDelete, onClose }) {
  const key = linkKeyOfId(link.id)
  const type = linkTypeOf(link.id)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 glass w-[min(92%,460px)] px-5 py-4 animate-fade-in">
      <div className="flex items-center justify-between mb-2.5">
        <span
          className="text-[11px] px-2 py-0.5 rounded-full border"
          style={{ color: type.color, borderColor: `${type.color}55`, background: `${type.color}14` }}
        >
          {type.label} · 粗细 {link.width.toFixed(1)}
        </span>
        <button
          onClick={onClose}
          title="关闭 · ESC"
          className="w-7 h-7 -mr-1.5 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-100 hover:bg-white/10 text-base leading-none transition-colors"
        >
          ×
        </button>
      </div>

      <p className="text-sm text-slate-200 leading-snug mb-3">
        <span className="text-slate-100">{nameOf(link.source)}</span>
        <span className="text-slate-500 mx-2">—</span>
        <span className="text-slate-100">{nameOf(link.target)}</span>
      </p>

      <div className="flex items-center gap-3 mb-3.5">
        <span className="text-[11px] text-slate-500 shrink-0">连线粗细</span>
        <input
          type="range"
          min={LINK_WIDTH_MIN}
          max={LINK_WIDTH_MAX}
          step={0.05}
          value={link.width}
          onChange={(e) => onChangeWidth(key, parseFloat(e.target.value))}
          className="flex-1"
        />
        <span className="text-xs text-glow w-8 text-right tabular-nums shrink-0">
          {link.width.toFixed(2)}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-[10px] text-slate-600">拖动滑块立即生效 · 自动保存</p>
        <button
          onClick={() => onDelete(link)}
          className="text-xs px-3 py-1.5 rounded-lg border border-red-400/35 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors"
        >
          删除此连线
        </button>
      </div>
    </div>
  )
}
