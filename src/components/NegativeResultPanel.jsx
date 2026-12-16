import { useEffect, useState } from 'react'
import { NEGATIVE_FIELDS, buildNegativeCard } from '../lib/researchExtractor.js'

/**
 * 阴性结果上传：结构化表单（假设/变量/方法/失败现象/归因/避坑建议）
 * 提交后生成暗红阴性星：可挂接到文献星（自动连结构线），并自动生成复现清单
 * 退出：右上角 X / 底部取消 / ESC，关闭即丢弃表单内容，不保存
 */
export default function NegativeResultPanel({ paperCards = [], onAdd, onBack }) {
  const [form, setForm] = useState(() =>
    Object.fromEntries([['title', ''], ...NEGATIVE_FIELDS.map((f) => [f.key, ''])]),
  )
  const [paperId, setPaperId] = useState('')
  const [error, setError] = useState('')

  // ESC 关闭：直接丢弃，不保存
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onBack()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }))

  const submit = () => {
    const missing = NEGATIVE_FIELDS.filter((f) => f.required && !form[f.key].trim())
    if (missing.length > 0) {
      setError(`请填写必填项：${missing.map((f) => f.label).join('、')}`)
      return
    }
    const paperCard = paperCards.find((c) => c.id === paperId) || null
    onAdd(buildNegativeCard(form, paperCard))
  }

  const fieldCls =
    'w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-red-400/50 resize-none placeholder:text-slate-600'

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-2xl p-8 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">
            <span className="text-red-400">✦</span> 记录阴性结果
          </h2>
          <button
            onClick={onBack}
            title="关闭（不保存）· ESC"
            className="w-8 h-8 -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-100 hover:bg-white/10 text-lg leading-none transition-colors"
          >
            ×
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          失败的实验同样值得被看见。结构化记录后将生成一颗
          <span className="text-red-400"> 暗红阴性星</span>
          ，挂接到文献星并自动生成可勾选的复现清单。
        </p>

        {/* 挂接文献星 */}
        <label className="block text-xs text-slate-500 mb-1">挂接文献星</label>
        <select
          value={paperId}
          onChange={(e) => setPaperId(e.target.value)}
          className={`${fieldCls} mb-1 appearance-none`}
        >
          <option value="">（不挂接 · 独立成星，归入「阴性结果」星系）</option>
          {paperCards.map((p) => (
            <option key={p.id} value={p.id}>
              {p.content || p.title}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-slate-600 mb-4">
          挂接后阴性星将继承该文献的星系颜色位置，并自动连一条结构线到文献星。
        </p>

        {/* 简称（可选） */}
        <label className="block text-xs text-slate-500 mb-1">
          简称 <span className="text-slate-600">（可选，默认取假设前 18 字）</span>
        </label>
        <input
          value={form.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="例如：大 batch size 提升收敛精度（失败）"
          className={`${fieldCls} mb-4`}
        />

        {/* 结构化字段 */}
        {NEGATIVE_FIELDS.map((f) => (
          <div key={f.key} className="mb-4">
            <label className="block text-xs text-slate-500 mb-1">
              {f.label}
              {f.required && <span className="text-red-400 ml-1">*</span>}
            </label>
            <textarea
              value={form[f.key]}
              onChange={(e) => setField(f.key, e.target.value)}
              rows={f.rows}
              placeholder={f.placeholder}
              className={fieldCls}
            />
          </div>
        ))}

        {error && <p className="text-sm text-red-400 mb-3">{error}</p>}

        <div className="flex gap-3">
          <button
            onClick={onBack}
            className="flex-1 py-3 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm hover:bg-white/10 transition-colors"
          >
            取消
          </button>
          <button
            onClick={submit}
            className="flex-[2] py-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-300 text-sm font-medium hover:bg-red-500/25 transition-colors"
          >
            ✦ 生成阴性星 + 复现清单
          </button>
        </div>
      </div>
    </div>
  )
}
