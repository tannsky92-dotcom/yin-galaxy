import { useState } from 'react'
import {
  linkTypeOf,
  linkKeyOfId,
  LINK_WIDTH_MIN,
  LINK_WIDTH_MAX,
} from '../lib/galaxy.js'

/**
 * 关联线列表（右侧，可折叠）：3D 里细线不好点，列表作为主要操作入口
 * - 列出所有已建立的关系：节点A — 节点B（按类型着色）
 * - 每行一个滑块，单独调这根线的粗细（0.4~3，实时重绘）
 * - 每行提供删除按钮；点击行选中对应连线（3D 中高亮）
 */
export default function LinkListPanel({
  links,
  nameOf,
  selectedId,
  onSelect,
  onChangeWidth,
  onDelete,
}) {
  const [open, setOpen] = useState(true)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute right-4 top-28 z-10 glass px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
      >
        ☰ 关联线 {links.length}
      </button>
    )
  }

  return (
    <div className="absolute right-4 top-28 bottom-28 z-10 w-64 pointer-events-none">
      <div className="glass p-2.5 h-full pointer-events-auto overflow-y-auto">
        <div className="flex items-center justify-between px-1.5 pb-2">
          <p className="text-[11px] text-slate-500">
            关联线列表 · <span className="text-slate-300">{links.length}</span> 条
          </p>
          <button
            onClick={() => setOpen(false)}
            className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors"
          >
            收起 ▾
          </button>
        </div>

        {links.length === 0 ? (
          <p className="text-[11px] text-slate-600 px-1.5 leading-relaxed">
            还没有连线。开启「连线模式」依次点击两个节点即可建立关联。
          </p>
        ) : (
          links.map((l) => {
            const key = linkKeyOfId(l.id)
            const type = linkTypeOf(l.id)
            const selected = l.id === selectedId
            return (
              <div
                key={l.id}
                className={`rounded-lg border px-2.5 py-2 mb-1.5 transition-colors ${
                  selected
                    ? 'border-glow/45 bg-glow/10'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                }`}
              >
                <button
                  onClick={() => onSelect(selected ? null : l.id)}
                  title="点击在 3D 中选中这根连线"
                  className="w-full text-left mb-1.5"
                >
                  <span
                    className="inline-block text-[9px] px-1.5 py-0.5 rounded border mr-1.5 align-middle"
                    style={{
                      color: type.color,
                      borderColor: `${type.color}55`,
                      background: `${type.color}14`,
                    }}
                  >
                    {type.label}
                  </span>
                  <span className="text-[11px] text-slate-300 align-middle">
                    {nameOf(l.source)} <span className="text-slate-600">—</span>{' '}
                    {nameOf(l.target)}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={LINK_WIDTH_MIN}
                    max={LINK_WIDTH_MAX}
                    step={0.05}
                    value={l.width}
                    title={`粗细 ${l.width.toFixed(2)}`}
                    onChange={(e) => onChangeWidth(key, parseFloat(e.target.value))}
                    className="flex-1"
                  />
                  <span className="text-[10px] text-slate-400 w-7 text-right tabular-nums shrink-0">
                    {l.width.toFixed(1)}
                  </span>
                  <button
                    onClick={() => onDelete(l)}
                    title="删除此连线"
                    className="w-5 h-5 flex items-center justify-center rounded text-slate-600 hover:text-red-400 hover:bg-red-500/10 text-sm leading-none transition-colors shrink-0"
                  >
                    ×
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
