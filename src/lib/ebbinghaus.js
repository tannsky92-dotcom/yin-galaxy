// 艾宾浩斯遗忘曲线模型（真实时间版）
// 记忆保持率 R(t) = e^(-t / S)，t 为距上次复习的真实天数，S 为记忆稳定度（天）
// 时间基准为本机时间 Date.now()：lastReview 为毫秒时间戳，随真实时间自动衰减

export const DAY_MS = 86400000 // 一天的毫秒数

export const INITIAL_STABILITY = 1 // 新知识点初始稳定度：约 1 天

/** 计算某张卡片在 nowMs 时刻的记忆保持率 (0~1)；时间自动取本机时间 */
export function retention(card, nowMs = Date.now()) {
  const s = card.stability > 0 ? card.stability : INITIAL_STABILITY
  const last =
    typeof card.lastReview === 'number' && card.lastReview > 0 ? card.lastReview : nowMs
  const t = Math.max(0, (nowMs - last) / DAY_MS)
  return Math.exp(-t / s)
}

/** 复习一张卡片：重置复习时间为当前时刻并提升稳定度。越接近遗忘，复习收益越大 */
export function reviewCard(card, nowMs = Date.now()) {
  const r = retention(card, nowMs)
  const gain = 1.6 + (1 - r) * 1.6 // 1.6x ~ 3.2x
  return {
    ...card,
    stability: Math.min(365, card.stability * gain),
    lastReview: nowMs,
    reviews: card.reviews + 1,
  }
}

/**
 * 自评复习（复习流程的「记住了 / 没记住」）
 * - remembered=true：重置复习时间为当前时刻（恢复亮度），稳定度提升，
 *   下次复习时间随之自动排后
 * - remembered=false：不重置复习时间（星星保持暗、留在待复习列表），稳定度回退
 */
export function selfReview(card, nowMs, remembered) {
  const r = retention(card, nowMs)
  const next = { ...card, reviews: card.reviews + 1 }
  if (remembered) {
    const gain = 1.6 + (1 - r) * 1.6 // 1.6x ~ 3.2x
    next.stability = Math.min(365, card.stability * gain)
    next.lastReview = nowMs
  } else {
    next.stability = Math.max(0.5, card.stability * 0.5)
  }
  return next
}

/** 下次建议复习时间（保持率降至 35% 之前），返回毫秒时间戳 */
export function nextReviewTime(card) {
  const last =
    typeof card.lastReview === 'number' && card.lastReview > 0 ? card.lastReview : Date.now()
  return last + card.stability * Math.log(1 / 0.35) * DAY_MS
}

/** 保持率分级描述 */
export function retentionLevel(r) {
  if (r >= 0.8) return { label: '记忆清晰', color: '#7dd3fc' }
  if (r >= 0.5) return { label: '逐渐模糊', color: '#fbbf24' }
  if (r >= 0.25) return { label: '即将遗忘', color: '#fb923c' }
  return { label: '濒临消失', color: '#f87171' }
}
