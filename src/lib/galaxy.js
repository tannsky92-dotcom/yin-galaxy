// 星系图数据：按关键词共现自动生成关联边
// 边结构 { source, target, weight } 直接供 react-force-graph 使用
// weight = 共享关键词数量，用于视觉上的关联强度

/**
 * 依据共享关键词构建关联边（id 对），后续可手动追加
 * @param {boolean} sameGalaxyOnly 为 true 时只在同一 galaxy/课题内连线（防跨课题串线）
 */
export function buildLinks(cards, maxLinksPerStar = 2, sameGalaxyOnly = false) {
  const links = []
  const degree = new Map()
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      if (
        sameGalaxyOnly &&
        (cards[i].galaxy || '未分类') !== (cards[j].galaxy || '未分类')
      ) {
        continue
      }
      const shared = cards[i].keywords.filter((k) => cards[j].keywords.includes(k))
      if (shared.length === 0) continue
      const di = degree.get(cards[i].id) || 0
      const dj = degree.get(cards[j].id) || 0
      if (di >= maxLinksPerStar || dj >= maxLinksPerStar) continue
      links.push({
        source: cards[i].id,
        target: cards[j].id,
        weight: shared.length,
      })
      degree.set(cards[i].id, di + 1)
      degree.set(cards[j].id, dj + 1)
    }
  }
  return links
}

/** 无向边唯一键（排序保证一致） */
export function linkKey(a, b) {
  return a < b ? `${a}~${b}` : `${b}~${a}`
}

/* ---------- 删除星星/星系时的连线清理 ---------- */

/** 无向键（a~b）两端是否任一端在 ids 中 */
function keyTouches(key, ids) {
  const [a, b] = String(key).split('~')
  return ids.has(a) || ids.has(b)
}

/** 过滤手动连线：任一端被删除的线移除 */
export function manualLinksExcluding(manualLinks, ids) {
  return manualLinks.filter((l) => !ids.has(l.source) && !ids.has(l.target))
}

/** 过滤隐藏线记录（linkKey 数组）：任一端被删除的键移除 */
export function keysExcluding(keyList, ids) {
  return keyList.filter((k) => !keyTouches(k, ids))
}

/** 过滤线宽映射（linkKey -> width）：任一端被删除的条目移除 */
export function widthsExcluding(linkWidths, ids) {
  const out = {}
  for (const [k, w] of Object.entries(linkWidths || {})) {
    if (!keyTouches(k, ids)) out[k] = w
  }
  return out
}

/* ---------- 连线粗细（每条连线单独调节） ---------- */

export const LINK_WIDTH_MIN = 0.4
export const LINK_WIDTH_MAX = 3
export const LINK_WIDTH_DEFAULT = 0.8

/** 限制并取整到 0.05 步长；非法值回退默认 0.8 */
export function clampLinkWidth(v) {
  if (typeof v !== 'number' || Number.isNaN(v)) return LINK_WIDTH_DEFAULT
  return Math.max(LINK_WIDTH_MIN, Math.min(LINK_WIDTH_MAX, Math.round(v * 20) / 20))
}

/** 从 linkWidths 映射 / 旧 link 对象取宽度；旧数据没有 width 的自动补 0.8 */
export function resolveLinkWidth(linkWidths, key, link) {
  const w = linkWidths?.[key] ?? link?.width
  return typeof w === 'number' && w >= LINK_WIDTH_MIN && w <= LINK_WIDTH_MAX
    ? w
    : LINK_WIDTH_DEFAULT
}

/** 由连线 id 解析无向键（去掉类型前缀） */
export function linkKeyOfId(id) {
  return typeof id === 'string' && id.includes(':')
    ? id.split(':').slice(1).join(':')
    : null
}

/* ---------- 连线类型（按 id 前缀） ---------- */

export const LINK_TYPE = {
  s: { label: '结构线', color: '#93c5fd' },
  c: { label: '引文线', color: '#c084fc' },
  a: { label: '共现线', color: '#93c5fd' },
  m: { label: '手动线', color: '#fbbf24' },
}

export function linkTypeOf(linkId) {
  const prefix = typeof linkId === 'string' ? linkId.split(':')[0] : ''
  return LINK_TYPE[prefix] || LINK_TYPE.a
}
