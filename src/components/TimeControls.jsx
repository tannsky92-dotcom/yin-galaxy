/**
 * 时间控制（真实时间版）
 * - 记忆时间自动读取本机时间 Date.now()，随真实时间衰减，无需手动推进
 * - 预览滑块默认关闭；打开后可预览「N 天后」的记忆状态（不影响真实时间）
 */
export default function TimeControls({
  nowMs,
  sliderOn,
  onToggleSlider,
  offsetDays,
  onOffset,
  dueCount,
}) {
  const timeStr = new Date(nowMs).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

  return (
    <div className="glass px-5 py-3.5 flex items-center gap-5 select-none">
      <div className="flex flex-col gap-1 flex-1 min-w-[220px]">
        <div className="flex justify-between text-xs text-slate-400">
          <span>
            当前时间：<span className="text-glow font-medium">{timeStr}</span>
            <span className="text-slate-600 ml-1.5">· 记忆随真实时间自动衰减</span>
          </span>
          {dueCount > 0 ? (
            <span className="text-orange-300">⚠ {dueCount} 颗星濒临遗忘</span>
          ) : (
            <span className="text-slate-500">星系稳定</span>
          )}
        </div>

        {sliderOn ? (
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={60}
              step={0.5}
              value={offsetDays}
              onChange={(e) => onOffset(parseFloat(e.target.value))}
              className="flex-1"
            />
            <span className="text-[11px] text-slate-400 w-28 text-right tabular-nums shrink-0">
              预览 {offsetDays.toFixed(1)} 天后
            </span>
          </div>
        ) : (
          <p className="text-[11px] text-slate-600">
            时间自动读取本机 Date.now() · 复习可重新点亮星星
          </p>
        )}
      </div>

      <button
        onClick={onToggleSlider}
        title={sliderOn ? '关闭预览滑块，回到真实时间' : '打开预览滑块，快进查看遗忘'}
        className={`px-3 py-1.5 rounded-lg border text-xs transition-colors shrink-0 ${
          sliderOn
            ? 'bg-glow/15 border-glow/40 text-glow'
            : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
        }`}
      >
        {sliderOn ? '关闭预览滑块' : '打开预览滑块'}
      </button>
    </div>
  )
}
