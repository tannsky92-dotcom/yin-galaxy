import { useEffect, useRef, useState } from 'react'

/**
 * 划分段落弹窗：
 * - 在整篇笔记原文中选中一段文字并起名
 * - 创建后自动把相关卡片（关键词/标题匹配）归入该段落
 * - 笔记原文可继续补充（随数据持久化）
 */
export default function ParagraphModal({
  noteText,
  paragraphs = [],
  onUpdateNoteText,
  onCreate,
  onClose,
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const taRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = () => {
    const n = name.trim()
    if (!n) {
      setError('请先给这段段落起个名字')
      return
    }
    if (paragraphs.some((p) => p.name === n)) {
      setError('已存在同名段落，请换一个名字')
      return
    }
    const ta = taRef.current
    const start = ta?.selectionStart ?? 0
    const end = ta?.selectionEnd ?? 0
    const selected = (ta?.value || '').slice(start, end).trim()
    if (selected.length < 4) {
      setError('请先在笔记原文中选中一段文字（不少于 4 个字）')
      return
    }
    const result = onCreate(n, selected)
    if (result?.error) {
      setError(result.error)
      return
    }
    onClose()
  }

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass w-full max-w-lg p-6 animate-fade-in max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs px-2.5 py-1 rounded-full border border-glow/40 text-glow">
            ✂ 划分段落
          </span>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-200 text-lg leading-none transition-colors"
          >
            ×
          </button>
        </div>

        <p className="text-xs text-slate-500 mb-3 leading-relaxed">
          在下方整篇笔记中<span className="text-glow">选中一段文字</span>并起名，
          系统会把关键词相关的卡片自动归入该段落；之后可在左侧「段落」区折叠查看、重命名。
        </p>

        <label className="block text-xs text-slate-500 mb-1">段落名称</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例如：光合作用阶段 / 牛顿定律…"
          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-glow/50 placeholder:text-slate-600 mb-3"
        />

        <label className="block text-xs text-slate-500 mb-1">
          整篇笔记（拖动选中其中一段）
        </label>
        <textarea
          ref={taRef}
          value={noteText}
          onChange={(e) => onUpdateNoteText(e.target.value)}
          rows={9}
          placeholder={
            noteText
              ? ''
              : '暂无笔记原文：可在此粘贴/补充笔记全文，再选中一段创建段落'
          }
          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2.5 text-[13px] text-slate-300 leading-relaxed focus:outline-none focus:border-glow/50 placeholder:text-slate-600 resize-none mb-3"
        />

        {error && <p className="text-xs text-red-400 mb-2">{error}</p>}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm hover:bg-white/10 transition-colors"
          >
            取消
          </button>
          <button
            onClick={submit}
            className="flex-1 py-2.5 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors"
          >
            创建段落并归入相关卡片
          </button>
        </div>
      </div>
    </div>
  )
}
