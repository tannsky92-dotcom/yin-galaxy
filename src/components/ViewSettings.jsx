import { useState } from 'react'
import { LABEL_FONT_MIN, LABEL_FONT_MAX } from '../lib/uiSettings.js'

/**
 * 显示设置（顶栏 ⚙ 下拉）：
 * - 星系名称文字：字号滑块 12~40、颜色选择器（纯色，无发光）
 * - 卫星陨石环带：显示/隐藏开关（节点多时自动减少卫星数量）
 * 所有设置存 localStorage，刷新保留
 */
export default function ViewSettings({ settings, onChange }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors ${
          open
            ? 'bg-glow/15 border-glow/40 text-glow'
            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
        }`}
      >
        ⚙ 显示设置
      </button>

      {open && (
        <>
          {/* 点击遮罩收起 */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full mt-2 z-20 glass w-64 p-4 animate-fade-in">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-slate-300">显示设置</p>
              <span className="text-[10px] text-slate-600">自动保存</span>
            </div>

            {/* 星系名称字号 */}
            <div className="mb-3.5">
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>星系名称字号</span>
                <span className="text-glow tabular-nums">{settings.labelFontSize}px</span>
              </div>
              <input
                type="range"
                min={LABEL_FONT_MIN}
                max={LABEL_FONT_MAX}
                step={1}
                value={settings.labelFontSize}
                onChange={(e) => onChange({ labelFontSize: parseInt(e.target.value, 10) })}
                className="w-full"
              />
            </div>

            {/* 星系名称颜色 */}
            <div className="flex items-center justify-between mb-3.5">
              <span className="text-[11px] text-slate-400">星系名称颜色（纯色）</span>
              <input
                type="color"
                value={settings.labelColor}
                onChange={(e) => onChange({ labelColor: e.target.value })}
                title="星系名称文字颜色"
                className="w-9 h-7 rounded-md bg-black/30 border border-white/15 cursor-pointer p-0.5"
              />
            </div>

            {/* 卫星陨石环带 */}
            <label className="flex items-start gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.showSatellites}
                onChange={(e) => onChange({ showSatellites: e.target.checked })}
                className="w-3.5 h-3.5 mt-0.5 accent-sky-400 shrink-0"
              />
              <span className="text-[11px] text-slate-400 leading-relaxed">
                显示主星卫星陨石环带
                <span className="block text-[10px] text-slate-600 mt-0.5">
                  虚线轨道 + 慢转小点 · 节点多时自动减少数量
                </span>
              </span>
            </label>
          </div>
        </>
      )}
    </div>
  )
}
