import { KIND_LABEL, KIND_COLOR } from '../lib/researchExtractor.js'

const KIND_ORDER = ['question', 'method', 'conclusion']

/**
 * 科研要素审阅面板：按论文分组展示抽取的研究问题/方法/结论，
 * 勾选后生成文献星；同时展示参考文献解析与跨论文引文匹配结果
 */
export default function ResearchReviewPanel({
  papers,
  items,
  references,
  onChangeItems,
  onGenerate,
  onBack,
}) {
  const checkedCount = items.filter((i) => i.checked).length

  const toggle = (id) =>
    onChangeItems(items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)))

  const toggleAll = () => {
    const allChecked = checkedCount === items.length
    onChangeItems(items.map((i) => ({ ...i, checked: !allChecked })))
  }

  const matchedRefs = references.filter((r) => r.matchedPaperId).length

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-3xl p-7 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">AI 抽取结果审阅</h2>
          <button
            onClick={onBack}
            className="text-sm text-slate-400 hover:text-glow transition-colors"
          >
            ← 重新导入
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          已解析 {papers.length} 篇文献，抽取 {items.length} 个科研要素、
          {references.length} 条参考文献（其中 {matchedRefs} 条匹配到已上传论文，将生成引文连线）。
        </p>

        <label className="flex items-center gap-2 text-sm text-slate-300 mb-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={checkedCount === items.length && items.length > 0}
            onChange={toggleAll}
            className="w-4 h-4 accent-purple-400"
          />
          全选（已选 {checkedCount} / {items.length}）
        </label>

        {/* 按论文分组的要素列表 */}
        <div className="max-h-[46vh] overflow-y-auto space-y-4 pr-1 mb-5">
          {papers.map((p) => {
            const paperItems = items.filter((i) => i.paperId === p.id)
            const paperRefs = references.filter((r) => r.paperId === p.id)
            return (
              <div key={p.id} className="border border-white/10 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-purple-400/[0.07] border-b border-white/10">
                  <p className="text-sm font-medium text-slate-100 truncate">
                    📄 {p.title}
                    {p.year && <span className="text-slate-500 ml-2">({p.year})</span>}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{p.fileName}</p>
                </div>

                {paperItems.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-500">
                    未抽取到要素（文本可能过短或缺少章节结构）
                  </p>
                ) : (
                  <div className="divide-y divide-white/5">
                    {KIND_ORDER.map((kind) =>
                      paperItems
                        .filter((i) => i.kind === kind)
                        .map((i) => (
                          <label
                            key={i.id}
                            className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors ${
                              i.checked ? 'bg-white/[0.02]' : 'opacity-55'
                            } hover:bg-white/[0.04]`}
                          >
                            <input
                              type="checkbox"
                              checked={i.checked}
                              onChange={() => toggle(i.id)}
                              className="w-4 h-4 mt-0.5 accent-purple-400 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-1">
                                <span
                                  className="text-[10px] px-1.5 py-0.5 rounded border shrink-0"
                                  style={{
                                    color: KIND_COLOR[i.kind],
                                    borderColor: `${KIND_COLOR[i.kind]}55`,
                                    background: `${KIND_COLOR[i.kind]}14`,
                                  }}
                                >
                                  {KIND_LABEL[i.kind]}
                                </span>
                                <span className="text-sm text-slate-200 truncate">{i.title}</span>
                                <span className="text-[10px] text-slate-600 ml-auto shrink-0">
                                  {Math.round(i.confidence * 100)}%
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                                {i.content}
                              </p>
                            </div>
                          </label>
                        )),
                    )}
                  </div>
                )}

                {/* 参考文献解析结果 */}
                {paperRefs.length > 0 && (
                  <div className="px-4 py-2.5 bg-black/20 border-t border-white/10">
                    <p className="text-[11px] text-slate-500 mb-1.5">
                      参考文献 {paperRefs.length} 条：
                    </p>
                    <div className="space-y-1">
                      {paperRefs.map((r) => (
                        <p key={r.id} className="text-[11px] text-slate-500 truncate">
                          [{r.key}] {r.title}
                          {r.year ? ` (${r.year})` : ''}
                          {r.matchedPaperId ? (
                            <span className="text-purple-300 ml-1.5">✓ 匹配已上传论文 · 将连引文线</span>
                          ) : (
                            <span className="text-slate-600 ml-1.5">（外部文献）</span>
                          )}
                          {r.citations > 0 && (
                            <span className="text-slate-600 ml-1.5">正文引用 ×{r.citations}</span>
                          )}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          onClick={onGenerate}
          disabled={checkedCount === 0}
          className="w-full py-3 rounded-xl bg-purple-400/15 border border-purple-300/40 text-purple-300 text-sm font-medium hover:bg-purple-400/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ✨ 生成文献星图（{checkedCount} 颗要素星 + {papers.length} 颗文献星）
        </button>
      </div>
    </div>
  )
}
