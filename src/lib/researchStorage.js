// localStorage 持久化：保存/恢复科研模式星图数据（文献星 + 连线）
// 时间模型升级：lastReview 迁移为真实毫秒时间戳（timeMode: 'real'），
// 旧数据按原 simDays=0 状态换算（等价于从当前时刻起算），不清除 localStorage

const KEY = 'yin-galaxy:research:v1'

export function saveResearch({
  cards,
  papers,
  citationLinks = [],
  manualLinks = [],
  hiddenLinks = [],
  linkWidths = {},
}) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cards,
        papers,
        citationLinks,
        manualLinks,
        hiddenLinks,
        linkWidths,
        timeMode: 'real', // 真实时间模型标记：lastReview 为毫秒时间戳
        savedAt: Date.now(),
      }),
    )
  } catch {
    // 存储不可用时静默降级
  }
}

export function loadResearch() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!Array.isArray(data.cards) || data.cards.length === 0) return null

    const isReal = data.timeMode === 'real'
    const now = Date.now()
    // 旧数据 lastReview 为天数（通常为 0）-> 迁移为当前时间戳，保持「刚导入」状态
    const cards = isReal
      ? data.cards
      : data.cards.map((c) => ({ ...c, lastReview: now }))

    return {
      cards,
      papers: Array.isArray(data.papers) ? data.papers : [],
      citationLinks: Array.isArray(data.citationLinks) ? data.citationLinks : [],
      manualLinks: Array.isArray(data.manualLinks) ? data.manualLinks : [],
      hiddenLinks: Array.isArray(data.hiddenLinks) ? data.hiddenLinks : [],
      // 连线宽度映射（linkKey -> width）；旧数据无此字段时为空表，宽度回退默认 0.8
      linkWidths:
        data.linkWidths && typeof data.linkWidths === 'object' ? data.linkWidths : {},
    }
  } catch {
    return null
  }
}

export function clearResearch() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
