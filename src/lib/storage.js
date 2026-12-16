// localStorage 持久化：保存/恢复学生模式星图数据，兼容旧结构
// - 时间模型升级：lastReview 由「模拟天数」迁移为真实毫秒时间戳（timeMode: 'real'），
//   迁移按原 simDays 换算，保持旧数据当前记忆状态不变，之后随本机时间自然衰减
// - 新增段落（paragraphs）与笔记原文（noteText）；旧数据归入「默认星系/默认段落」，不清除

import { normalizeCard } from './extractor.js'
import { DAY_MS } from './ebbinghaus.js'

const KEY = 'yin-galaxy:student:v1'

export const DEFAULT_GALAXY = '默认星系'
export const DEFAULT_PARAGRAPH = '默认段落'

export function saveGalaxy({
  cards,
  manualLinks = [],
  hiddenLinks = [],
  linkWidths = {},
  paragraphs = [],
  noteText = '',
}) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cards,
        manualLinks,
        hiddenLinks,
        linkWidths,
        paragraphs,
        noteText,
        timeMode: 'real', // 真实时间模型标记：lastReview 为毫秒时间戳
        savedAt: Date.now(),
      }),
    )
  } catch {
    // 存储不可用时静默降级
  }
}

/** 读取已保存的星图；旧数据经迁移 + normalizeCard 补齐字段后返回 */
export function loadGalaxy() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!Array.isArray(data.cards) || data.cards.length === 0) return null

    const isReal = data.timeMode === 'real'
    const simDays = typeof data.simDays === 'number' ? data.simDays : 0
    const now = Date.now()

    // 旧数据迁移：lastReview/simDays 单位为「天」-> 换算为真实时间戳，
    // 保持加载瞬间的记忆保持率与原模拟状态一致
    const migrated = data.cards.map((c) => {
      if (isReal) return c
      const lr = typeof c.lastReview === 'number' ? c.lastReview : 0
      return { ...c, lastReview: now - Math.max(0, simDays - lr) * DAY_MS }
    })

    return {
      cards: migrated.map(normalizeCard),
      manualLinks: Array.isArray(data.manualLinks) ? data.manualLinks : [],
      hiddenLinks: Array.isArray(data.hiddenLinks) ? data.hiddenLinks : [],
      // 连线宽度映射（linkKey -> width）；旧数据无此字段时为空表，宽度回退默认 0.8
      linkWidths:
        data.linkWidths && typeof data.linkWidths === 'object' ? data.linkWidths : {},
      // 段落：旧数据无此字段时只有「默认段落」
      paragraphs:
        Array.isArray(data.paragraphs) && data.paragraphs.length > 0
          ? data.paragraphs
          : [{ name: DEFAULT_PARAGRAPH, text: '' }],
      noteText: typeof data.noteText === 'string' ? data.noteText : '',
    }
  } catch {
    return null
  }
}

export function clearGalaxy() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
