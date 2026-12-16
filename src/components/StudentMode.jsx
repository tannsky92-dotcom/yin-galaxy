import { useEffect, useMemo, useRef, useState } from 'react'
import ImportPanel from './ImportPanel.jsx'
import CandidatePanel from './CandidatePanel.jsx'
import PitfallPanel from './PitfallPanel.jsx'
import ForceGalaxy from './ForceGalaxy.jsx'
import TimeControls from './TimeControls.jsx'
import StarPopup from './StarPopup.jsx'
import SearchBar from './SearchBar.jsx'
import GalaxySidebar from './GalaxySidebar.jsx'
import LegendPanel from './LegendPanel.jsx'
import LinkListPanel from './LinkListPanel.jsx'
import LinkEditPanel from './LinkEditPanel.jsx'
import ParagraphModal from './ParagraphModal.jsx'
import ViewSettings from './ViewSettings.jsx'
import {
  extractCandidates,
  buildCardsFromCandidates,
  normalizeCard,
} from '../lib/extractor.js'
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
import { retention, selfReview, DAY_MS } from '../lib/ebbinghaus.js'
import { saveGalaxy, loadGalaxy, DEFAULT_PARAGRAPH } from '../lib/storage.js'
import { buildGalaxyColorMap } from '../lib/starColors.js'
import { loadUiSettings, saveUiSettings } from '../lib/uiSettings.js'
import { matchCardIdsForText } from '../lib/paragraph.js'

export default function StudentMode({ onBack }) {
  // 恢复 localStorage 中的旧星图数据（兼容旧结构；旧数据归入默认星系/默认段落）
  const restored = useMemo(() => loadGalaxy(), [])
  const [phase, setPhase] = useState(restored ? 'galaxy' : 'import')
  const [candidates, setCandidates] = useState([])
  const [cards, setCards] = useState(restored ? restored.cards : [])
  // 段落：[{ name, text }]；笔记原文 noteText 一并持久化
  const [paragraphs, setParagraphs] = useState(
    restored ? restored.paragraphs : [{ name: DEFAULT_PARAGRAPH, text: '' }],
  )
  const [noteText, setNoteText] = useState(restored ? restored.noteText : '')
  const [paragraphModal, setParagraphModal] = useState(false)
  const [popupId, setPopupId] = useState(null)

  // 记忆时间自动读取本机时间 Date.now()（每秒刷新），预览滑块默认关
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [timeSliderOn, setTimeSliderOn] = useState(false)
  const [offsetDays, setOffsetDays] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  // 预览滑块打开时 = 真实时间 + 偏移；关闭时 = 真实时间
  const effectiveNow = timeSliderOn ? nowMs + offsetDays * DAY_MS : nowMs

  // 关联线：手动新建 / 点击删除（隐藏自动线）
  const [manualLinks, setManualLinks] = useState(restored ? restored.manualLinks : [])
  const [hiddenLinks, setHiddenLinks] = useState(restored ? restored.hiddenLinks : [])
  // 每条连线单独的粗细（linkKey -> width，0.4~3，默认 0.8）：存 localStorage，刷新保留
  const [linkWidths, setLinkWidths] = useState(restored ? restored.linkWidths : {})
  const [linkMode, setLinkMode] = useState(false)
  const [linkSource, setLinkSource] = useState(null)
  const [selectedLinkId, setSelectedLinkId] = useState(null)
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
  const fgRef = useRef(null)

  // 持久化：卡片/连线/线宽/段落/笔记原文变化时写入 localStorage
  useEffect(() => {
    if (cards.length > 0) {
      saveGalaxy({ cards, manualLinks, hiddenLinks, linkWidths, paragraphs, noteText })
    }
  }, [cards, manualLinks, hiddenLinks, linkWidths, paragraphs, noteText])

  // 关联线 = 关键词共现自动线（只在同一星系内，不跨星系连线）+ 手动线
  const autoLinks = useMemo(() => buildLinks(cards, 2, true), [cards])
  const links = useMemo(() => {
    const hidden = new Set(hiddenLinks)
    const seen = new Set()
    const out = []
    for (const l of autoLinks) {
      const key = linkKey(l.source, l.target)
      if (hidden.has(key) || seen.has(key)) continue
      seen.add(key)
      out.push({
        id: `a:${key}`,
        source: l.source,
        target: l.target,
        weight: l.weight || 1,
        width: resolveLinkWidth(linkWidths, key, l),
      })
    }
    for (const l of manualLinks) {
      const key = linkKey(l.source, l.target)
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        id: `m:${key}`,
        source: l.source,
        target: l.target,
        weight: l.weight || 2,
        width: resolveLinkWidth(linkWidths, key, l),
      })
    }
    return out
  }, [autoLinks, manualLinks, hiddenLinks, linkWidths])

  // 星系列表（按首次出现顺序，含全部星系，供导航/切换/改名）
  const galaxies = useMemo(() => {
    const counts = new Map()
    for (const c of cards) {
      const g = c.galaxy || '默认星系'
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

  const popupCard = useMemo(
    () => cards.find((c) => c.id === popupId) || null,
    [cards, popupId],
  )
  // 待复习暗星队列：按保持率升序，最危急的排最前（只算当前可见星系）
  const dueCards = useMemo(
    () =>
      visibleCards
        .filter((c) => retention(c, effectiveNow) < 0.35)
        .sort((a, b) => retention(a, effectiveNow) - retention(b, effectiveNow)),
    [visibleCards, effectiveNow],
  )
  const dueCount = dueCards.length
  // 当前弹窗之外的下一颗待复习暗星（用于「复习下一颗」）
  const nextDueId = dueCards.find((c) => c.id !== popupId)?.id || null
  const dueRemaining = dueCards.filter((c) => c.id !== popupId).length

  // 导入 -> 候选关键词；按选择把全部候选归入目标星系（新笔记独立成组）
  const handleImport = (text, target) => {
    const { candidates: cands } = extractCandidates(text)
    if (cands.length === 0) return false
    const galaxy = target?.galaxy || '默认星系'
    cands.forEach((c) => {
      c.galaxy = galaxy
    })
    setCandidates(cands)
    setNoteText((prev) => (prev ? `${prev}\n\n${text.trim()}` : text.trim()))
    setPhase('candidates')
    return true
  }

  // 勾选的候选 -> 生成卡片（追加到现有星图，不清除旧数据）
  const handleGenerate = () => {
    const checked = candidates.filter((c) => c.checked)
    if (checked.length === 0) return
    const newCards = buildCardsFromCandidates(checked, candidates).map(normalizeCard)
    setCards((prev) => [...prev, ...newCards])
    setPhase('galaxy')
  }

  // 弹窗内编辑字段保存
  const handleSaveCard = (id, draft) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...draft } : c)))
  }

  // 弹窗内自评：记住了 -> 恢复亮度并排下次复习；没记住 -> 保持暗星。
  const handleSelfReview = (id, remembered) => {
    setCards((prev) =>
      prev.map((c) => (c.id === id ? selfReview(c, effectiveNow, remembered) : c)),
    )
  }

  // 复习下一颗暗星
  const handleNextReview = () => {
    if (nextDueId) setPopupId(nextDueId)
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

  // 删除连线：手动线移除，自动线隐藏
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

  const cardById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const nameOf = (id) => cardById.get(id)?.title || id
  const selectedLink = links.find((l) => l.id === selectedLinkId) || null

  // 搜索定位：相机飞行 + 闪烁高亮
  const handleLocate = (id) => {
    fgRef.current?.flash(id)
    fgRef.current?.flyToNode(id)
  }

  // 点击星系：聚焦 + 展开/收起该星系的已关联节点列表
  const handleFocusGalaxy = (name) => {
    setActiveGalaxy((prev) => (prev === name ? null : name))
    fgRef.current?.flyToGalaxy(name)
  }

  // 星系切换（顶栏下拉框）：只显示选中星系
  const handleSwitchGalaxy = (name) => {
    setViewGalaxy(name)
    setActiveGalaxy(null)
    setSelectedLinkId(null)
    if (name) setTimeout(() => fgRef.current?.flyToGalaxy(name), 350)
  }

  // 星系改名：更新所有卡片归属，3D 标签/下拉框/左侧导航自动同步
  const renameGalaxy = (oldName, newName) => {
    const v = (newName || '').trim()
    if (!v || v === oldName) return
    setCards((prev) => prev.map((c) => (c.galaxy === oldName ? { ...c, galaxy: v } : c)))
    if (viewGalaxy === oldName) setViewGalaxy(v)
    if (activeGalaxy === oldName) setActiveGalaxy(v)
  }

  // 段落改名：段落表 + 卡片归属同步更新
  const renameParagraph = (oldName, newName) => {
    const v = (newName || '').trim()
    if (!v || v === oldName) return
    if (paragraphs.some((p) => p.name === v)) return
    setParagraphs((prev) => prev.map((p) => (p.name === oldName ? { ...p, name: v } : p)))
    setCards((prev) =>
      prev.map((c) => (c.paragraph === oldName ? { ...c, paragraph: v } : c)),
    )
  }

  // 划分段落：创建段落并把相关卡片归入（返回匹配数或错误）
  const createParagraph = (name, text) => {
    const matched = matchCardIdsForText(cards, text)
    setParagraphs((prev) => [...prev, { name, text }])
    if (matched.length > 0) {
      const ids = new Set(matched)
      setCards((prev) =>
        prev.map((c) => (ids.has(c.id) ? { ...c, paragraph: name } : c)),
      )
    }
    return { ok: true, count: matched.length }
  }

  // 删除星系：确认后删除该星系的全部卡片及相关连线，其他星系不受影响
  const deleteGalaxy = (name) => {
    const doomed = cards.filter((c) => (c.galaxy || '默认星系') === name)
    if (doomed.length === 0) return
    const ok = window.confirm(
      `确定删除星系「${name}」吗？\n将删除该星系的 ${doomed.length} 颗卡片及所有相关连线，其他星系不受影响。此操作不可撤销。`,
    )
    if (!ok) return
    const ids = new Set(doomed.map((c) => c.id))
    setCards((prev) => prev.filter((c) => !ids.has(c.id)))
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
    setManualLinks((prev) => manualLinksExcluding(prev, ids))
    setHiddenLinks((prev) => keysExcluding(prev, ids))
    setLinkWidths((prev) => widthsExcluding(prev, ids))
    if (linkSource === id) setLinkSource(null)
    setPopupId(null)
    setSelectedLinkId(null)
  }

  const toggleLinkMode = () => {
    setLinkMode((v) => !v)
    setLinkSource(null)
  }

  return (
    <div className="h-full w-full relative">
      {phase === 'import' && (
        <ImportPanel
          galaxies={galaxyNames}
          onImport={handleImport}
          onBack={cards.length > 0 ? () => setPhase('galaxy') : null}
        />
      )}

      {phase === 'candidates' && (
        <CandidatePanel
          candidates={candidates}
          onChange={setCandidates}
          onGenerate={handleGenerate}
          onBack={() => setPhase('import')}
        />
      )}

      {phase === 'pitfall' && (
        <PitfallPanel
          mode="student"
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
          {/* 3D 力导向星图主体：占满视口 */}
          <ForceGalaxy
            ref={fgRef}
            cards={visibleCards}
            links={visibleLinks}
            nowMs={effectiveNow}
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
                阴性星系 <span className="text-slate-500 font-normal">· 学生模式</span>
              </h1>
              {/* 星系切换：只显示选中星系 */}
              <select
                value={viewGalaxy}
                onChange={(e) => handleSwitchGalaxy(e.target.value)}
                title="星系切换：只显示选中的星系"
                className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-glow/50 cursor-pointer"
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
                知识点 <span className="text-glow">{visibleCards.length}</span> 颗
              </span>
              <span>
                关联 <span className="text-glow">{visibleLinks.length}</span> 条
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
                onClick={() => setPhase('pitfall')}
                className="px-3 py-1.5 rounded-lg border border-orange-300/30 bg-orange-400/10 text-orange-300 hover:bg-orange-400/20 transition-colors"
              >
                ⚠ 主动避坑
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

          {/* 搜索框 */}
          <SearchBar cards={visibleCards} onLocate={handleLocate} />

          {/* 左侧星系导航（可收起/改名/段落区） */}
          <GalaxySidebar
            galaxies={galaxies}
            cards={visibleCards}
            links={visibleLinks}
            galaxyColors={galaxyColors}
            active={activeGalaxy}
            onFocus={handleFocusGalaxy}
            onLocateNode={handleLocate}
            mode="student"
            collapsed={ui.sidebarCollapsed}
            onToggleCollapsed={() => updateUi({ sidebarCollapsed: !ui.sidebarCollapsed })}
            onRenameGalaxy={renameGalaxy}
            onDeleteGalaxy={deleteGalaxy}
            paragraphs={paragraphs}
            onRenameParagraph={renameParagraph}
            onStartParagraph={() => setParagraphModal(true)}
          />

          {/* 图例（右下角可折叠） */}
          <LegendPanel mode="student" galaxies={visibleGalaxyNames} galaxyColors={galaxyColors} />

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

          {/* 时间控制：自动读取本机时间，预览滑块默认关 */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(90%,640px)] z-10">
            <TimeControls
              nowMs={effectiveNow}
              sliderOn={timeSliderOn}
              onToggleSlider={() => {
                setTimeSliderOn((v) => !v)
                setOffsetDays(0)
              }}
              offsetDays={offsetDays}
              onOffset={setOffsetDays}
              dueCount={dueCount}
            />
          </div>

          {/* 划分段落弹窗 */}
          {paragraphModal && (
            <ParagraphModal
              noteText={noteText}
              paragraphs={paragraphs}
              onUpdateNoteText={setNoteText}
              onCreate={createParagraph}
              onClose={() => setParagraphModal(false)}
            />
          )}

          {/* 星星弹窗 */}
          {popupCard && (
            <StarPopup
              key={popupCard.id}
              card={popupCard}
              nowMs={effectiveNow}
              galaxies={galaxyNames}
              paragraphs={paragraphs.map((p) => p.name)}
              dueRemaining={dueRemaining}
              onClose={() => setPopupId(null)}
              onSave={handleSaveCard}
              onSelfReview={handleSelfReview}
              onNextReview={nextDueId ? handleNextReview : null}
              onDelete={deleteCard}
            />
          )}
        </div>
      )}
    </div>
  )
}
