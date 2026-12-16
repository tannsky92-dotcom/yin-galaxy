import { useMemo, useState } from 'react'
import { isPitfallCard, matchPitfalls, buildPitfallMemo } from '../lib/pitfall.js'

/**
 * 主动避坑面板：
 * - 学生模式输入考试范围 -> AI 匹配星图中相关坑星（易错点）
 * - 科研模式输入新课题   -> AI 匹配星图中相关阴性星（失败实验）
 * 匹配结果按相关度排序，可逐颗定位到星图；并生成可一键复制的避坑备忘录
 */

function RelevanceBar({ value }) {
  const pct = Math.round(value * 100)
  return (
    <div className="flex items-center gap-2 shrink-0">
      <div className="w-16 h-1 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: '#fb923c' }} />
      </div>
      <span className="text-[11px] w-8 text-right text-orange-300">{pct}%</span>
    </div>
  )
}

export default function PitfallPanel({ mode, cards, onLocate, onBack }) {
  const isStudent = mode === 'student'
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null) // { matches, memo }
  const [copied, setCopied] = useState(false)

  const pitfallCount = useMemo(
    () => cards.filter((c) => isPitfallCard(c, mode)).length,
    [cards, mode],
  )

  const run = () => {
    const q = query.trim()
    if (q.length < 4) {
      setError(isStudent ? '请输入考试范围（至少 4 个字）' : '请输入新课题（至少 4 个字）')
      return
    }
    const matches = matchPitfalls(q, cards, mode)
    setResult({ matches, memo: buildPitfallMemo(mode, q, matches) })
    setError('')
    setCopied(false)
  }

  const copyMemo = async () => {
    if (!result) return
    let ok = false
    try {
      await navigator.clipboard.writeText(result.memo)
      ok = true
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = result.memo
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    setCopied(ok)
    if (ok) setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-2xl p-8 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">
            <span className="text-orange-300">⚠</span> 主动避坑
          </h2>
          <button
            onClick={onBack}
            className="text-sm text-slate-400 hover:text-glow transition-colors"
          >
            ← 返回星图
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          {isStudent
            ? '输入考试范围，AI 将匹配星图中的相关坑星（易错点），生成考前避坑备忘录。'
            : '输入新课题，AI 将匹配星图中的相关阴性星（失败实验），生成开工前的避坑备忘录。'}
        </p>

        {pitfallCount === 0 && (
          <div className="mb-4 px-4 py-3 rounded-xl border border-orange-300/25 bg-orange-400/[0.06] text-xs text-orange-200/80 leading-relaxed">
            {isStudent
              ? '当前星图还没有坑星：点击星星卡片，把类型切换为「易错点」即可标记为坑星。'
              : '当前星图还没有阴性星：点击顶栏「✦ 记录阴性结果」记录失败实验。'}
          </div>
        )}

        <label className="block text-xs text-slate-500 mb-1">
          {isStudent ? '考试范围' : '新课题'}
        </label>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          rows={3}
          placeholder={
            isStudent
              ? '例如：期末考第一章到第三章：牛顿运动定律、光合作用、艾宾浩斯遗忘曲线…'
              : '例如：打算用注意力机制做图像去噪，关注残差结构与纹理恢复…'
          }
          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-orange-300/50 resize-none placeholder:text-slate-600"
        />

        {error && <p className="text-sm text-red-400 mt-2">{error}</p>}

        <button
          onClick={run}
          className="w-full mt-4 py-3 rounded-xl bg-orange-400/15 border border-orange-300/40 text-orange-300 text-sm font-medium hover:bg-orange-400/25 transition-colors"
        >
          ⚠ AI 匹配{isStudent ? '坑星' : '阴性星'}，生成避坑备忘录
        </button>

        {result && (
          <div className="mt-6 border-t border-white/10 pt-5">
            <p className="text-sm font-medium text-slate-200 mb-3">
              匹配结果{' '}
              <span className="text-orange-300">{result.matches.length}</span>{' '}
              {isStudent ? '颗坑星' : '条阴性结果'}
            </p>

            {result.matches.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed mb-5">
                {pitfallCount === 0
                  ? isStudent
                    ? '星图中还没有坑星。复习时把易错知识点标记为「易错点」，下次即可自动匹配。'
                    : '星图中还没有阴性星。记录失败实验后，开新课题时即可自动匹配。'
                  : '没有匹配到相关的坑。可以换个说法补充更多关键词再试。'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[34vh] overflow-y-auto pr-1 mb-5">
                {result.matches.map((m) => (
                  <div
                    key={m.card.id}
                    className="p-3 rounded-xl border border-red-400/20 bg-red-500/[0.05]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-100 truncate">
                        {isStudent ? '⚠' : '✦'} {m.card.title}
                      </span>
                      <RelevanceBar value={m.relevance} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-500 border border-white/10">
                        {m.card.galaxy || '未分类'}
                      </span>
                      {m.matched.map((t) => (
                        <span
                          key={t}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-orange-400/10 text-orange-300/90 border border-orange-300/25"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed line-clamp-2">
                      {isStudent
                        ? m.card.content
                        : m.card.negative?.failure || m.card.content}
                    </p>
                    {!isStudent && m.card.negative?.advice && (
                      <p className="text-xs text-amber-300/80 mt-1 leading-relaxed line-clamp-2">
                        避坑建议：{m.card.negative.advice}
                      </p>
                    )}
                    <button
                      onClick={() => onLocate(m.card.id)}
                      className="mt-2 text-[11px] text-orange-300/90 hover:text-orange-200 underline underline-offset-2 transition-colors"
                    >
                      在星图中定位 →
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* 避坑备忘录 */}
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium text-slate-200">避坑备忘录</p>
              <button
                onClick={copyMemo}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  copied
                    ? 'border-green-400/40 bg-green-400/10 text-green-300'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {copied ? '✓ 已复制' : '复制备忘录'}
              </button>
            </div>
            <pre className="text-xs text-slate-300 bg-black/30 border border-white/10 rounded-xl p-4 leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto font-cosmic">
              {result.memo}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
