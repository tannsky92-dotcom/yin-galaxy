import { useMemo, useState } from 'react'

/**
 * 左侧星系导航（可收起/展开，状态持久化）：
 * - 点击大目录（galaxy）聚焦到该星系，并在其下方展开面板
 * - 展开面板列出该星系下「已建立关联」的节点名，点击聚焦到对应星星
 * - 未关联任何连线的节点不显示，避免杂乱
 * - 星系名可点击 ✎ 改名（同步到 3D 标签、切换下拉框等所有位置）
 * - 学生模式附「段落」区：划分段落、折叠展开、重命名、列出段落内卡片
 */

/** 行内改名输入框：Enter/失焦保存，Esc 取消 */
function RenameInput({ initial, onSave, onCancel }) {
  const [value, setValue] = useState(initial)
  const commit = () => {
    const v = value.trim()
    if (v && v !== initial) onSave(v)
    else onCancel()
  }
  return (
    <input
      autoFocus
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') onCancel()
      }}
      onBlur={commit}
      className="w-full bg-black/40 border border-glow/40 rounded-md px-1.5 py-0.5 text-[12px] text-slate-100 focus:outline-none"
    />
  )
}

export default function GalaxySidebar({
  galaxies,
  cards = [],
  links = [],
  galaxyColors = {},
  active,
  onFocus,
  onLocateNode,
  mode = 'student',
  collapsed = false,
  onToggleCollapsed,
  onRenameGalaxy,
  onDeleteGalaxy,
  paragraphs = [],
  onRenameParagraph,
  onStartParagraph,
}) {
  // 改名编辑态：{ kind: 'galaxy' | 'paragraph', name }
  const [editing, setEditing] = useState(null)
  // 段落展开态（段落名集合）
  const [openParagraphs, setOpenParagraphs] = useState(() => new Set())

  // 出现在任意连线中的节点 id 集合
  const linkedIds = useMemo(() => {
    const s = new Set()
    for (const l of links) {
      s.add(typeof l.source === 'object' ? l.source.id : l.source)
      s.add(typeof l.target === 'object' ? l.target.id : l.target)
    }
    return s
  }, [links])

  // 某星系下已建立关联的节点（保持卡片顺序）
  const linkedNodesOf = (name) =>
    cards.filter((c) => (c.galaxy || '默认星系') === name && linkedIds.has(c.id))

  const cardsOfParagraph = (name) => cards.filter((c) => (c.paragraph || '默认段落') === name)

  const toggleParagraph = (name) =>
    setOpenParagraphs((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  /* ---------- 收起态：仅一个小按钮 ---------- */
  if (collapsed) {
    return (
      <button
        onClick={onToggleCollapsed}
        title="展开星系导航"
        className="absolute left-4 top-28 z-10 glass px-3 py-2 text-xs text-slate-400 hover:text-slate-200 transition-colors"
      >
        ▸ 星系导航
      </button>
    )
  }

  return (
    <div className="absolute left-4 top-28 bottom-28 z-10 w-52 pointer-events-none">
      <div className="glass p-2.5 h-full pointer-events-auto overflow-y-auto">
        <div className="flex items-center justify-between px-1.5 pb-2">
          <p className="text-[11px] text-slate-500">星系导航</p>
          <button
            onClick={onToggleCollapsed}
            title="收起导航"
            className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors"
          >
            ◂ 收起
          </button>
        </div>

        {/* ---------- 星系列表 ---------- */}
        {galaxies.map((g) => {
          const expanded = active === g.name
          const nodes = expanded ? linkedNodesOf(g.name) : []
          const isEditing = editing?.kind === 'galaxy' && editing.name === g.name
          return (
            <div key={g.name} className="mb-1">
              <div
                className={`w-full flex items-center justify-between gap-1.5 text-left rounded-lg border transition-all duration-300 group ${
                  expanded
                    ? 'bg-glow/15 border-glow/40 shadow-[0_0_14px_rgba(125,211,252,0.15)]'
                    : 'border-transparent hover:bg-white/5'
                }`}
              >
                {isEditing ? (
                  <div className="flex-1 px-2 py-1.5">
                    <RenameInput
                      initial={g.name}
                      onSave={(v) => {
                        setEditing(null)
                        onRenameGalaxy?.(g.name, v)
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => onFocus(g.name)}
                      className={`flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-2 text-sm ${
                        expanded ? 'text-glow' : 'text-slate-300'
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full shrink-0"
                        style={{
                          background: galaxyColors[g.name] || '#7dd3fc',
                          boxShadow: `0 0 5px ${galaxyColors[g.name] || '#7dd3fc'}`,
                        }}
                      />
                      <span className="truncate">{g.name}</span>
                    </button>
                    <button
                      onClick={() => setEditing({ kind: 'galaxy', name: g.name })}
                      title="星系改名"
                      className="text-[10px] text-slate-600 hover:text-glow px-1 transition-colors shrink-0"
                    >
                      ✎
                    </button>
                    <button
                      onClick={() => onDeleteGalaxy?.(g.name)}
                      title={`删除星系「${g.name}」及其所有卡片与连线`}
                      className={`text-[10px] text-slate-600 hover:text-red-400 px-1 transition-all shrink-0 ${
                        expanded ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      🗑
                    </button>
                    <button
                      onClick={() => onFocus(g.name)}
                      className="text-[10px] text-slate-500 pr-2 shrink-0"
                    >
                      {g.count}
                      <span
                        className="ml-1 inline-block transition-transform duration-300"
                        style={{ transform: expanded ? 'rotate(90deg)' : '' }}
                      >
                        ▸
                      </span>
                    </button>
                  </>
                )}
              </div>

              {/* 展开面板：该星系下已建立关联的节点 */}
              {expanded && (
                <div className="mt-1 mb-1.5 ml-2 pl-2.5 border-l border-glow/20 space-y-0.5 animate-fade-in">
                  {nodes.length === 0 ? (
                    <p className="text-[10px] text-slate-600 py-1">暂无已关联节点</p>
                  ) : (
                    nodes.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => onLocateNode?.(c.id)}
                        title={c.title}
                        className="w-full text-left text-[11px] text-slate-400 hover:text-glow hover:bg-glow/10 rounded-md px-2 py-1 truncate transition-colors"
                      >
                        ✧ {c.title}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )
        })}

        {/* ---------- 段落区（学生模式） ---------- */}
        {mode === 'student' && (
          <>
            <div className="border-t border-white/10 my-2" />
            <div className="flex items-center justify-between px-1.5 pb-1.5">
              <p className="text-[11px] text-slate-500">段落</p>
              <button
                onClick={onStartParagraph}
                title="选中整篇笔记的一段，起名并归入相关卡片"
                className="text-[10px] px-2 py-0.5 rounded-md border border-glow/30 bg-glow/10 text-glow hover:bg-glow/20 transition-colors"
              >
                + 划分段落
              </button>
            </div>

            {paragraphs.map((p) => {
              const open = openParagraphs.has(p.name)
              const members = open ? cardsOfParagraph(p.name) : []
              const isEditing = editing?.kind === 'paragraph' && editing.name === p.name
              return (
                <div key={p.name} className="mb-1">
                  {isEditing ? (
                    <div className="px-2 py-1">
                      <RenameInput
                        initial={p.name}
                        onSave={(v) => {
                          setEditing(null)
                          onRenameParagraph?.(p.name, v)
                        }}
                        onCancel={() => setEditing(null)}
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 rounded-lg hover:bg-white/5 transition-colors">
                      <button
                        onClick={() => toggleParagraph(p.name)}
                        title={p.text ? p.text.slice(0, 80) : '点击展开段落内卡片'}
                        className="flex-1 min-w-0 flex items-center gap-1.5 px-2 py-1.5 text-left"
                      >
                        <span
                          className="inline-block transition-transform duration-300 text-[9px] text-slate-500 shrink-0"
                          style={{ transform: open ? 'rotate(90deg)' : '' }}
                        >
                          ▸
                        </span>
                        <span className="text-[12px] text-slate-300 truncate">{p.name}</span>
                        <span className="text-[10px] text-slate-600 shrink-0">
                          {cardsOfParagraph(p.name).length}
                        </span>
                      </button>
                      <button
                        onClick={() => setEditing({ kind: 'paragraph', name: p.name })}
                        title="段落改名"
                        className="text-[10px] text-slate-600 hover:text-glow px-1.5 transition-colors shrink-0"
                      >
                        ✎
                      </button>
                    </div>
                  )}

                  {open && (
                    <div className="mt-0.5 mb-1.5 ml-2 pl-2.5 border-l border-white/15 space-y-0.5 animate-fade-in">
                      {members.length === 0 ? (
                        <p className="text-[10px] text-slate-600 py-1">
                          暂无卡片 · 在卡片弹窗可手动归入段落
                        </p>
                      ) : (
                        members.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => onLocateNode?.(c.id)}
                            title={c.title}
                            className="w-full text-left text-[11px] text-slate-400 hover:text-glow hover:bg-glow/10 rounded-md px-2 py-1 truncate transition-colors"
                          >
                            ✧ {c.title}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}
