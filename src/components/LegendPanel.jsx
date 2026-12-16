import { useState } from 'react'
import { galaxyColorOf, NEGATIVE_COLOR } from '../lib/starColors.js'

/**
 * 右下角固定图例面板（可折叠，不遮挡星图）
 * - 两种模式均展示 galaxy（学科/课题）颜色对应表，颜色按创建顺序取固定色板
 * - 学生模式：坑星暗红 / 亮度=记忆强度 / 连线=关联
 * - 科研模式：阴性星暗红 / 连线类型 / 亮度含义
 */

function Dot({ color, gradient }) {
  return (
    <span
      className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
      style={{
        background: gradient || color,
        boxShadow: `0 0 6px ${color}`,
      }}
    />
  )
}

function LineSwatch({ color = 'rgba(147,197,253,0.8)' }) {
  return <span className="inline-block w-3.5 h-[2px] rounded-full shrink-0" style={{ background: color }} />
}

function Entry({ swatch, label, desc }) {
  return (
    <div className="flex items-center gap-2 leading-tight">
      <span className="w-4 flex justify-center shrink-0">{swatch}</span>
      <span className="text-slate-300 truncate">{label}</span>
      {desc && <span className="text-slate-500 ml-auto shrink-0">{desc}</span>}
    </div>
  )
}

export default function LegendPanel({ mode, galaxies = [], galaxyColors = {} }) {
  const [open, setOpen] = useState(true)
  const colorOf = (name) => galaxyColors[name] || galaxyColorOf(name)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="absolute bottom-4 right-4 z-10 glass px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
      >
        ▤ 图例
      </button>
    )
  }

  return (
    <div className="absolute bottom-4 right-4 z-10 glass w-60 px-4 py-3 animate-fade-in flex flex-col max-h-[62vh]">
      <div className="flex items-center justify-between mb-2 shrink-0">
        <p className="text-xs font-medium text-slate-300">图例</p>
        <button
          onClick={() => setOpen(false)}
          className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors"
        >
          收起 ▾
        </button>
      </div>

      <div className="overflow-y-auto space-y-1.5 text-[11px] pr-1">
        {mode === 'student' ? (
          <>
            <p className="text-[10px] text-slate-500 mb-1">学科 / 星系颜色（固定色板 · 按创建顺序）</p>
            {galaxies.map((name) => (
              <Entry key={name} swatch={<Dot color={colorOf(name)} />} label={name} />
            ))}
            <div className="border-t border-white/10 my-1.5" />
            <Entry swatch={<Dot color={NEGATIVE_COLOR} />} label="坑星" desc="暗红" />
            <Entry swatch={<LineSwatch />} label="连线" desc="知识关联" />
            <Entry swatch={<span className="text-slate-400">☀</span>} label="亮度" desc="记忆强度" />
            <p className="text-[10px] text-slate-600 pt-1 leading-relaxed">
              知识星按学科（galaxy）上色，刷新不变；亮度随遗忘曲线衰减，复习可重新点亮。
            </p>
          </>
        ) : (
          <>
            <p className="text-[10px] text-slate-500 mb-1">学科 / 课题颜色（固定色板 · 按创建顺序）</p>
            {galaxies.map((name) => (
              <Entry key={name} swatch={<Dot color={colorOf(name)} />} label={name} />
            ))}
            <div className="border-t border-white/10 my-1.5" />
            <Entry swatch={<Dot color={NEGATIVE_COLOR} />} label="阴性星" desc="暗红" />
            <Entry swatch={<LineSwatch color="rgba(192,132,252,0.85)" />} label="连线" desc="结构/引文/手动" />
            <Entry swatch={<span className="text-slate-400">☀</span>} label="亮度·大小" desc="文献星最亮" />
            <p className="text-[10px] text-slate-600 pt-1 leading-relaxed">
              颜色只由学科（galaxy）决定，刷新不变；阴性结果恒为暗红星。
            </p>
          </>
        )}
      </div>
    </div>
  )
}
