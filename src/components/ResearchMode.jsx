import { useEffect, useMemo, useRef, useState } from 'react'
import PdfImportPanel from './PdfImportPanel.jsx'
import ResearchReviewPanel from './ResearchReviewPanel.jsx'
import NegativeResultPanel from './NegativeResultPanel.jsx'
import PitfallPanel from './PitfallPanel.jsx'
import ForceGalaxy from './ForceGalaxy.jsx'
import ResearchPopup from './ResearchPopup.jsx'
import SearchBar from './SearchBar.jsx'
import GalaxySidebar from './GalaxySidebar.jsx'
import LegendPanel from './LegendPanel.jsx'
import LinkListPanel from './LinkListPanel.jsx'
import LinkEditPanel from './LinkEditPanel.jsx'
import ViewSettings from './ViewSettings.jsx'
import { extractResearch, buildResearchGalaxy } from '../lib/researchExtractor.js'
import {
  buildLinks,
  linkKey,
  linkKeyOfId,
  clampLinkWidth,
  resolveLinkWidth,
  manualLinksExcluding,
  keysExcluding,
  widthsExcluding,
} from '../lib/galaxy.js'
import { saveResearch, loadResearch } from '../lib/researchStorage.js'
import { buildGalaxyColorMap } from '../lib/starColors.js'
import { loadUiSettings, saveUiSettings } from '../lib/uiSettings.js'

/**
 * 科研模式：上传论文 PDF -> AI 抽取研究问题/方法/结论/引用关系
 * -> 渲染文献星图（文献星 + 要素星），引文自动连线，支持关联线自建
 */
export default function ResearchMode({ onBack }) {
  const restored = useMemo(() => loadResearch(), [])
  const [phase, setPhase] = useState(restored ? 'galaxy' : 'import')

  // 星图数据
  const [papers, setPapers] = useState(restored ? restored.papers : [])
  const [cards, setCards] = useState(restored ? restored.cards : [])
  const [citationLinks, setCitationLinks] = useState(restored ? restored.citationLinks : [])

  // 当前批次的抽取结果（审阅阶段）
  const [batch, setBatch] = useState(null) // { papers, items, references }

  // 关联线自建：手动新建 / 点击删除（隐藏自动线）
  const [manualLinks, setManualLinks] = useState(restored ? restored.manualLinks : [])
  const [hiddenLinks, setHiddenLinks] = useState(restored ? restored.hiddenLinks : [])
  // 每条连线单独的粗细（linkKey -> width，0.4~3，默认 0.8）：存 localStorage，刷新保留
  const [linkWidths, setLinkWidths] = useState(restored ? restored.linkWidths : {})
  const [linkMode, setLinkMode] = useState(false)
  const [linkSource, setLinkSource] = useState(null)
  const [selectedLinkId, setSelectedLinkId] = useState(null)

  const [popupId, setPopupId] = useState(null)
  const [activeGalaxy, setActiveGalaxy] = useState(null)
  // 星系切换：'' = 全部星系；否则只显示选中星系
  const [viewGalaxy, setViewGalaxy] = useState('')
  // 显示设置（星系名字号/颜色、环带开关、侧栏收起）：存 localStorage
  const [ui, setUi] = useState(() => loadUiSettings())
  const updateUi = (patch) =>
    setUi((prev) => {
      const next = { ...prev, ...patch }
      saveUiSettings(next)
      return next
    })
  // 记忆/亮度按本机真实时间计算（科研星稳定度 365 天，衰减极慢）
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])
  const fgRef = useRef(null)

  // 轻提示（清理跨课题连线等反馈）
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  // 持久化
  useEffect(() => {
    if (cards.length > 0) {
      saveResearch({ cards, papers, citationLinks, manualLinks, hiddenLinks, linkWidths })
    }
  }, [cards, papers, citationLinks, manualLinks, hiddenLinks, linkWidths])

  // 结构连线：要素星 -> 所属文献星（星座骨架）
  const structLinks = useMemo(() => {
    const out = []
    const paperCards = new Map()
    for (const c of cards) if (c.kind === 'paper') paperCards.set(c.paperId, c.id)
    for (const c of cards) {
      if (c.kind === 'paper') continue
      const pid = paperCards.get(c.paperId)
      if (pid) out.push({ source: c.id, target: pid, weight: 1 })
    }
    return out
  }, [cards])

  // 关键词共现自动线：只在同一 galaxy/课题内连接，防止跨课题串线
  const autoLinks = useMemo(() => buildLinks(cards, 3, true), [cards])

  // 汇总：结构线 + 引文线 + 共现线（排除已删除）+ 手动线；每条线附自身 width
  const links = useMemo(() => {
    const hidden = new Set(hiddenLinks)
    const seen = new Set()
    const out = []
    const add = (l, prefix, fallbackWeight) => {
      const key = linkKey(l.source, l.target)
      if (hidden.has(key) || seen.has(key) || l.source === l.target) return
      seen.add(key)
      out.push({
        id: `${prefix}:${key}`,
        source: l.source,
        target: l.target,
        weight: l.weight || fallbackWeight,
        width: resolveLinkWidth(linkWidths, key, l),
      })
    }
    for (const l of structLinks) add(l, 's', 1)
    for (const l of citationLinks) add(l, 'c', 3)
    for (const l of autoLinks) add(l, 'a', 1)
    for (const l of manualLinks) add(l, 'm', 2)
    return out
  }, [structLinks, citationLinks, autoLinks, manualLinks, hiddenLinks, linkWidths])

  // 星系列表（按首次出现/创建顺序）
  const galaxies = useMemo(() => {
    const counts = new Map()
    for (const c of cards) {
      const g = c.galaxy || '未分类'
      counts.set(g, (counts.get(g) || 0) + 1)
    }
    return [...counts.entries()].map(([name, count]) => ({ name, count }))
  }, [cards])
  const galaxyNames = useMemo(() => galaxies.map((g) => g.name), [galaxies])
  // galaxy 颜色：按创建顺序取固定色板，刷新不变
  const galaxyColors = useMemo(() => buildGalaxyColorMap(galaxyNames), [galaxyNames])

  // 星系切换过滤：只显示选中星系的卡片与两端都在其中的连线
  const visibleCards = useMemo(
    () =>
      viewGalaxy
        ? cards.filter((c) => (c.galaxy || '默认星系') === viewGalaxy)
        : cards,
    [cards, viewGalaxy],
  )
  const visibleIds = useMemo(() => new Set(visibleCards.map((c) => c.id)), [visibleCards])
  const visibleLinks = useMemo(
    () => links.filter((l) => visibleIds.has(l.source) && visibleIds.has(l.target)),
    [links, visibleIds],
  )
  const visibleGalaxyNames = useMemo(
    () => (viewGalaxy ? [viewGalaxy] : galaxyNames),
    [viewGalaxy, galaxyNames],
  )

  // 星系改名：更新所有卡片归属，3D 标签/下拉框/左侧导航自动同步
  const renameGalaxy = (oldName, newName) => {
    const v = (newName || '').trim()
    if (!v || v === oldName) return
    setCards((prev) => prev.map((c) => (c.galaxy === oldName ? { ...c, galaxy: v } : c)))
    if (viewGalaxy === oldName) setViewGalaxy(v)
    if (activeGalaxy === oldName) setActiveGalaxy(v)
  }

  // 星系切换（顶栏下拉框）：只显示选中星系
  const handleSwitchGalaxy = (name) => {
    setViewGalaxy(name)
    setActiveGalaxy(null)
    setSelectedLinkId(null)
    if (name) setTimeout(() => fgRef.current?.flyToGalaxy(name), 350)
  }

  // 删除星系/课题：确认后删除其全部卡片及相关连线（含引文线），其他课题不受影响
  const deleteGalaxy = (name) => {
    const doomed = cards.filter((c) => (c.galaxy || '默认星系') === name)
    if (doomed.length === 0) return
    const ok = window.confirm(
      `确定删除课题「${name}」吗？\n将删除该课题的 ${doomed.length} 颗卡片及所有相关连线（含引文线），其他课题不受影响。此操作不可撤销。`,
    )
    if (!ok) return
    const ids = new Set(doomed.map((c) => c.id))
    setCards((prev) => prev.filter((c) => !ids.has(c.id)))
    setPapers((prev) => prev.filter((p) => p.shortTitle !== name))
    setCitationLinks((prev) => prev.filter((l) => !ids.has(l.source) && !ids.has(l.target)))
    setManualLinks((prev) => manualLinksExcluding(prev, ids))
    setHiddenLinks((prev) => keysExcluding(prev, ids))
    setLinkWidths((prev) => widthsExcluding(prev, ids))
    if (viewGalaxy === name) setViewGalaxy('')
    if (activeGalaxy === name) setActiveGalaxy(null)
    if (popupId && ids.has(popupId)) setPopupId(null)
    if (linkSource && ids.has(linkSource)) setLinkSource(null)
    setSelectedLinkId(null)
  }

  // 删除单颗星星：确认后删除该卡片及其所有连线
  const deleteCard = (id) => {
    const card = cards.find((c) => c.id === id)
    if (!card) return
    const ok = window.confirm(
      `确定删除星星「${card.title}」吗？\n其所有连线也会一并删除，此操作不可撤销。`,
    )
    if (!ok) return
    const ids = new Set([id])
    setCards((prev) => prev.filter((c) => c.id !== id))
    setCitationLinks((prev) => prev.filter((l) => !ids.has(l.source) && !ids.has(l.target)))
    setManualLinks((prev) => manualLinksExcluding(prev, ids))
    setHiddenLinks((prev) => keysExcluding(prev, ids))
    setLinkWidths((prev) => widthsExcluding(prev, ids))
    if (linkSource === id) setLinkSource(null)
    setPopupId(null)
    setSelectedLinkId(null)
  }

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const galaxyOfId = (id) => cardById.get(id)?.galaxy || '未分类'
  // 跨课题连线数（引文线为跨文献正常连线，不计入）
  const crossLinks = useMemo(
    () =>
      links.filter((l) => {
        if (typeof l.id === 'string' && l.id.startsWith('c:')) return false
        return galaxyOfId(l.source) !== galaxyOfId(l.target)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [links, cardById],
  )

  // 清理跨课题连线：手动线直接删除，自动/结构线加入隐藏；引文线保留
  const cleanCrossLinks = () => {
    const cross = (l) => galaxyOfId(l.source) !== galaxyOfId(l.target)
    const removedManual = manualLinks.filter(cross).length
    const hideKeys = links
      .filter((l) => {
        if (typeof l.id !== 'string') return false
        if (l.id.startsWith('c:') || l.id.startsWith('m:')) return false
        return cross(l)
      })
      .map((l) => l.id.split(':').slice(1).join(':'))
    const total = removedManual + hideKeys.length
    if (total === 0) {
      setToast('没有需要清理的跨课题连线')
      return
    }
    if (removedManual > 0) setManualLinks((prev) => prev.filter((l) => !cross(l)))
    if (hideKeys.length > 0) {
      setHiddenLinks((prev) => [...prev, ...hideKeys.filter((k) => !prev.includes(k))])
    }
    setToast(`已清理 ${total} 条跨课题连线（引文线保留）`)
  }

  const popupCard = useMemo(
    () => cards.find((c) => c.id === popupId) || null,
    [cards, popupId],
  )

  // 导入：pdf 文本 -> AI 抽取 -> 审阅
  const handleImport = (docs) => {
    const result = extractResearch(docs)
    if (result.papers.length === 0) return false
    setBatch(result)
    setPhase('review')
    return true
  }

  // 审阅完成：勾选的要素 + 文献 -> 生成星星与引文连线（追加到现有星图）
  const handleGenerate = () => {
    if (!batch) return
    const checked = batch.items.filter((i) => i.checked)
    const { cards: newCards, citationLinks: newCitations } = buildResearchGalaxy(
      batch.papers,
      checked,
      batch.references,
    )
    setPapers((prev) => [...prev, ...batch.papers])
    setCards((prev) => [...prev, ...newCards])
    setCitationLinks((prev) => [...prev, ...newCitations])
    setBatch(null)
    setPhase('galaxy')
  }

  const handleSaveCard = (id, draft) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...draft } : c)))
  }

  // 节点点击：连线模式下建立关联，否则弹卡片
  const handleNodeClick = (node) => {
    if (!linkMode) {
      setPopupId(node.id)
      return
    }
    if (!linkSource) {
      setLinkSource(node.id)
      return
    }
    if (linkSource === node.id) {
      setLinkSource(null)
      return
    }
    const key = linkKey(linkSource, node.id)
    const exists = links.some((l) => linkKey(l.source, l.target) === key)
    if (!exists) {
      setManualLinks((prev) => [...prev, { source: linkSource, target: node.id, weight: 2 }])
    }
    setLinkSource(null)
  }

  // 连线点击：选中它（再次点击取消），选中后由编辑面板调粗细/删除
  const handleLinkClick = (link) => {
    if (typeof link?.id !== 'string') return
    setSelectedLinkId((prev) => (prev === link.id ? null : link.id))
  }

  // 单条连线调粗细：写入 linkWidths（立即重绘，持久化）
  const handleLinkWidthChange = (key, w) => {
    if (!key) return
    setLinkWidths((prev) => ({ ...prev, [key]: clampLinkWidth(w) }))
  }

  // 删除连线：手动线移除，其余隐藏
  const deleteLink = (link) => {
    const key = linkKeyOfId(link?.id)
    if (!key) return
    if (link.id.startsWith('m:')) {
      setManualLinks((prev) => prev.filter((l) => linkKey(l.source, l.target) !== key))
    } else {
      setHiddenLinks((prev) => (prev.includes(key) ? prev : [...prev, key]))
    }
    setSelectedLinkId((prev) => (prev === link.id ? null : prev))
  }

  const nameOf = (id) => cardById.get(id)?.title || id
  const selectedLink = visibleLinks.find((l) => l.id === selectedLinkId) || null

  const handleLocate = (id) => {
    fgRef.current?.flash(id)
    fgRef.current?.flyToNode(id)
  }

  // 点击星系：聚焦 + 展开/收起该星系的已关联节点列表
  const handleFocusGalaxy = (name) => {
    setActiveGalaxy((prev) => (prev === name ? null : name))
    fgRef.current?.flyToGalaxy(name)
  }

  const toggleLinkMode = () => {
    setLinkMode((v) => !v)
    setLinkSource(null)
  }

  const paperCount = visibleCards.filter((c) => c.kind === 'paper').length
  const negativeCount = visibleCards.filter((c) => c.kind === 'negative').length

  return (
    <div className="h-full w-full relative">
      {phase === 'import' && (
        <PdfImportPanel
          onImport={handleImport}
          onBack={cards.length > 0 ? () => setPhase('galaxy') : onBack}
          hasExisting={cards.length > 0}
        />
      )}

      {phase === 'review' && batch && (
        <ResearchReviewPanel
          papers={batch.papers}
          items={batch.items}
          references={batch.references}
          onChangeItems={(items) => setBatch((b) => ({ ...b, items }))}
          onGenerate={handleGenerate}
          onBack={() => setPhase('import')}
        />
      )}

      {phase === 'negative' && (
        <NegativeResultPanel
          paperCards={cards.filter((c) => c.kind === 'paper')}
          onAdd={(card) => {
            setCards((prev) => [...prev, card])
            setPhase('galaxy')
          }}
          onBack={() => setPhase('galaxy')}
        />
      )}

      {phase === 'pitfall' && (
        <PitfallPanel
          mode="research"
          cards={cards}
          onLocate={(id) => {
            setPhase('galaxy')
            setTimeout(() => handleLocate(id), 350) // 等星图挂载并跑出节点坐标
          }}
          onBack={() => setPhase('galaxy')}
        />
      )}

      {phase === 'galaxy' && (
        <div className="absolute inset-0">
          <ForceGalaxy
            ref={fgRef}
            mode="research"
            cards={visibleCards}
            links={visibleLinks}
            nowMs={nowMs}
            galaxies={visibleGalaxyNames}
            galaxyColors={galaxyColors}
            selectedId={popupId}
            linkSource={linkMode ? linkSource : null}
            selectedLinkId={selectedLinkId}
            onNodeClick={handleNodeClick}
            onLinkClick={handleLinkClick}
            labelFontSize={ui.labelFontSize}
            labelColor={ui.labelColor}
            showSatellites={ui.showSatellites}
          />

          {/* 悬浮顶栏 */}
          <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 py-3 pointer-events-none z-10">
            <div className="flex items-center gap-3 pointer-events-auto">
              <button
                onClick={onBack}
                className="text-sm text-slate-400 hover:text-glow transition-colors"
              >
                ← 返回
              </button>
              <h1 className="text-base font-semibold text-slate-100">
                阴性星系 <span className="text-slate-500 font-normal">· 科研模式</span>
              </h1>
              {/* 星系切换：只显示选中星系 */}
              <select
                value={viewGalaxy}
                onChange={(e) => handleSwitchGalaxy(e.target.value)}
                title="星系切换：只显示选中的星系"
                className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-300/50 cursor-pointer"
              >
                <option value="" className="bg-slate-900">
                  全部星系（{galaxies.length}）
                </option>
                {galaxies.map((g) => (
                  <option key={g.name} value={g.name} className="bg-slate-900">
                    {g.name}（{g.count}）
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 pointer-events-auto">
              <span>
                文献 <span className="text-purple-300">{paperCount}</span> 篇
              </span>
              <span>
                星 <span className="text-purple-300">{visibleCards.length}</span> 颗
              </span>
              <span>
                连线 <span className="text-purple-300">{visibleLinks.length}</span> 条
              </span>
              <span>
                阴性 <span className="text-red-400">{negativeCount}</span> 颗
              </span>
              <button
                onClick={toggleLinkMode}
                className={`px-3 py-1.5 rounded-lg border transition-all duration-300 ${
                  linkMode
                    ? 'bg-amber-400/15 border-amber-300/50 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.2)]'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {linkMode ? '退出连线' : '连线模式'}
              </button>
              <button
                onClick={cleanCrossLinks}
                title="清除跨课题误连的自动/手动连线（引文线保留）"
                className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 transition-colors"
              >
                清理跨课题连线{crossLinks.length > 0 ? `（${crossLinks.length}）` : ''}
              </button>
              <button
                onClick={() => setPhase('pitfall')}
                className="px-3 py-1.5 rounded-lg border border-orange-300/30 bg-orange-400/10 text-orange-300 hover:bg-orange-400/20 transition-colors"
              >
                ⚠ 主动避坑
              </button>
              <button
                onClick={() => setPhase('negative')}
                className="px-3 py-1.5 rounded-lg border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors"
              >
                ✦ 记录阴性结果
              </button>
              <button
                onClick={() => setPhase('import')}
                className="px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors"
              >
                继续导入
              </button>
              <ViewSettings settings={ui} onChange={updateUi} />
            </div>
          </div>

          <SearchBar cards={visibleCards} onLocate={handleLocate} />

          <GalaxySidebar
            galaxies={galaxies}
            cards={visibleCards}
            links={visibleLinks}
            galaxyColors={galaxyColors}
            active={activeGalaxy}
            onFocus={handleFocusGalaxy}
            onLocateNode={handleLocate}
            mode="research"
            collapsed={ui.sidebarCollapsed}
            onToggleCollapsed={() => updateUi({ sidebarCollapsed: !ui.sidebarCollapsed })}
            onRenameGalaxy={renameGalaxy}
            onDeleteGalaxy={deleteGalaxy}
          />

          {/* 图例（右下角可折叠） */}
          <LegendPanel mode="research" galaxies={visibleGalaxyNames} galaxyColors={galaxyColors} />

          {/* 关联线列表（右侧，主要操作入口） */}
          <LinkListPanel
            links={visibleLinks}
            nameOf={nameOf}
            selectedId={selectedLinkId}
            onSelect={setSelectedLinkId}
            onChangeWidth={handleLinkWidthChange}
            onDelete={deleteLink}
          />

          {/* 选中连线的编辑面板 */}
          {selectedLink && (
            <LinkEditPanel
              key={selectedLink.id}
              link={selectedLink}
              nameOf={nameOf}
              onChangeWidth={handleLinkWidthChange}
              onDelete={deleteLink}
              onClose={() => setSelectedLinkId(null)}
            />
          )}

          {/* 连线模式提示 */}
          {linkMode && !selectedLink && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 glass px-4 py-2 text-xs text-amber-200/90 animate-fade-in whitespace-nowrap">
              {linkSource
                ? '再点击另一个节点完成连线 · 点击同一节点取消'
                : '连线模式：依次点击两个节点建立关联 · 点击连线选中后可调粗细/删除'}
            </div>
          )}

          {/* 轻提示（清理结果等） */}
          {toast && !linkMode && !selectedLink && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 glass px-4 py-2 text-xs text-slate-200 animate-fade-in whitespace-nowrap">
              {toast}
            </div>
          )}

          {popupCard && (
            <ResearchPopup
              key={popupCard.id}
              card={popupCard}
              galaxies={galaxyNames}
              onClose={() => setPopupId(null)}
              onSave={handleSaveCard}
              onDelete={deleteCard}
            />
          )}
        </div>
      )}
    </div>
  )
}
