import { useState } from 'react'
import { SAMPLE_NOTE } from '../lib/extractor.js'

/**
 * 笔记导入面板
 * - 粘贴笔记文本，AI 抽取知识点
 * - 归属选择：「加入当前星系」（选已有星系）或「新建星系」（独立成组，
 *   不混入旧星系，也不跨星系连线）
 */
export default function ImportPanel({ galaxies = [], onImport, onBack }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const hasGalaxies = galaxies.length > 0
  // 默认新建星系：新笔记独立成组，不混入旧星系
  const [choice, setChoice] = useState('new')
  const [joinGalaxy, setJoinGalaxy] = useState(galaxies[0] || '')
  const [newName, setNewName] = useState('')

  const submit = () => {
    if (!text.trim()) {
      setError('请先粘贴或输入笔记内容')
      return
    }
    // 新建星系未填名称时，自动取笔记首行作为星系名
    const auto =
      text.trim().split(/\n+/)[0].trim().slice(0, 10) ||
      `新笔记 ${new Date().toLocaleDateString('zh-CN')}`
    const target =
      choice === 'join' && hasGalaxies
        ? { mode: 'join', galaxy: joinGalaxy || galaxies[0] }
        : { mode: 'new', galaxy: (newName.trim() || auto).slice(0, 16) }
    const ok = onImport(text, target)
    if (!ok) setError('未能从文本中抽取出知识点，请尝试更完整的句子')
    else setError('')
  }

  const radioCls = (on) =>
    `flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
      on
        ? 'bg-glow/10 border-glow/40 text-glow'
        : 'bg-white/[0.03] border-white/10 text-slate-400 hover:bg-white/[0.06]'
    }`

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-2xl p-8 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">导入学习笔记</h2>
          {onBack && (
            <button
              onClick={onBack}
              className="text-sm text-slate-400 hover:text-glow transition-colors"
            >
              ← 返回星图
            </button>
          )}
        </div>
        <p className="text-sm text-slate-500 mb-5">
          粘贴课堂笔记、教材段落或复习资料，AI 将自动抽取知识点并点亮星图。
        </p>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="在这里粘贴你的笔记文本……"
          className="w-full h-56 bg-black/30 border border-white/10 rounded-xl p-4 text-sm text-slate-200 leading-relaxed resize-none focus:outline-none focus:border-glow/50 placeholder:text-slate-600"
        />

        {/* 星系归属选择 */}
        <div className="mt-4">
          <p className="text-xs text-slate-500 mb-2">本次笔记归入哪个星系？</p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label className={`${radioCls(choice === 'new')} flex-1`}>
              <input
                type="radio"
                checked={choice === 'new'}
                onChange={() => setChoice('new')}
                className="w-3.5 h-3.5 accent-sky-400"
              />
              <span className="flex-1">
                新建星系
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  新笔记独立成组，不混入旧星系、不跨星系连线
                </span>
              </span>
            </label>
            <label
              className={`${radioCls(choice === 'join' && hasGalaxies)} flex-1 ${
                hasGalaxies ? '' : 'opacity-40 cursor-not-allowed'
              }`}
            >
              <input
                type="radio"
                disabled={!hasGalaxies}
                checked={choice === 'join' && hasGalaxies}
                onChange={() => hasGalaxies && setChoice('join')}
                className="w-3.5 h-3.5 accent-sky-400"
              />
              <span className="flex-1">
                加入当前星系
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  {hasGalaxies ? '并入下方选择的已有星系' : '还没有已有星系'}
                </span>
              </span>
            </label>
          </div>

          {choice === 'new' ? (
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="新星系名称（留空则取笔记首行）"
              className="mt-2.5 w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-glow/50 placeholder:text-slate-600"
            />
          ) : (
            hasGalaxies && (
              <select
                value={joinGalaxy}
                onChange={(e) => setJoinGalaxy(e.target.value)}
                className="mt-2.5 w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-glow/50"
              >
                {galaxies.map((g) => (
                  <option key={g} value={g} className="bg-slate-900">
                    {g}
                  </option>
                ))}
              </select>
            )
          )}
        </div>

        {error && <p className="text-sm text-red-400 mt-2">{error}</p>}

        <div className="flex items-center justify-between mt-5">
          <button
            onClick={() => setText(SAMPLE_NOTE)}
            className="text-sm text-slate-400 hover:text-glow transition-colors underline underline-offset-4 decoration-slate-600"
          >
            使用示例笔记（生物 + 物理 + 记忆曲线）
          </button>
          <button
            onClick={submit}
            className="px-6 py-2.5 rounded-xl bg-glow/15 border border-glow/40 text-glow text-sm font-medium hover:bg-glow/25 transition-colors"
          >
            ✨ 抽取知识点，点亮星图
          </button>
        </div>
      </div>
    </div>
  )
}
