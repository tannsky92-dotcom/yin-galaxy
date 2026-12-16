// 段落划分：从整篇笔记中选中一段文字起名，自动把相关卡片归入该段落
// 匹配规则：段落文字与卡片关键词/标题做词元与子串重叠打分

const STOP_CHARS = new Set(
  '的了在是和与及或一个有被把将对于从以由根如但然因此所那我们他她它可已正进行不没就只还而且并其之乎者也么吗呢吧啊又再很更最都全部各每某该此上下中里外为到过着',
)

/** 文本切词元：中文按停用字切出 >=2 字段，英文取单词（小写） */
export function tokenize(text) {
  const out = new Set()
  for (const run of String(text).match(/[\u4e00-\u9fa5]+/g) || []) {
    let seg = ''
    for (const ch of run) {
      if (STOP_CHARS.has(ch)) {
        if (seg.length >= 2) out.add(seg)
        seg = ''
      } else seg += ch
    }
    if (seg.length >= 2) out.add(seg)
  }
  for (const m of String(text).match(/[A-Za-z][A-Za-z0-9\-]{1,}/g) || []) {
    out.add(m.toLowerCase())
  }
  return [...out]
}

/**
 * 找出与段落文字相关的卡片 id 列表
 * 打分：卡片关键词出现在段落中 +1；标题整词出现 +2；标题与词元重叠 +1
 */
export function matchCardIdsForText(cards, text) {
  const passage = String(text || '').toLowerCase()
  if (!passage.trim()) return []
  const tokens = tokenize(passage)
  const out = []
  for (const c of cards) {
    let score = 0
    for (const k of c.keywords || []) {
      if (k && passage.includes(String(k).toLowerCase())) score++
    }
    const title = (c.title || '').toLowerCase()
    if (title && passage.includes(title)) score += 2
    if (score === 0 && title) {
      for (const t of tokens) {
        if (title.includes(t)) {
          score++
          break
        }
      }
    }
    if (score >= 1) out.push(c.id)
  }
  return out
}
