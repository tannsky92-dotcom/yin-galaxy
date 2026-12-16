// 主动避坑：本地 AI 匹配引擎（无需联网，与项目其他引擎同为启发式规则）
// - 学生模式：输入考试范围 -> 匹配星图中相关坑星（type === 'trap'）
// - 科研模式：输入新课题   -> 匹配星图中相关阴性星（kind === 'negative'）
// 匹配维度：查询词元 -> 标题/关键词/正文 正向命中 + 卡片关键词 -> 查询文本 反向命中，
// 长中文复合词额外做二字词元宽松匹配。匹配后生成可复制的避坑备忘录。

import { termsOf } from './researchExtractor.js'

/** 从输入文本（考试范围 / 新课题）抽取查询词元 */
export function extractQueryTerms(text, max = 12) {
  return termsOf((text || '').trim(), max)
}

/** 中文词元的二字滑动词元（去重），用于长复合词的宽松匹配 */
function bigramsOf(term) {
  const out = []
  for (let i = 0; i + 2 <= term.length; i++) out.push(term.slice(i, i + 2))
  return [...new Set(out)]
}

function truncate(s, n) {
  const t = s || ''
  return t.length > n ? t.slice(0, n) + '…' : t
}

function pad(n) {
  return String(n).padStart(2, '0')
}

/** 卡片是否为避坑目标：学生模式坑星，科研模式阴性星 */
export function isPitfallCard(card, mode) {
  return mode === 'student'
    ? card.type === 'trap'
    : card.kind === 'negative' || card.type === 'negative'
}

/**
 * 匹配与查询相关的坑星 / 阴性星
 * @param {string} query 考试范围 / 新课题文本
 * @param {Array} cards 全部卡片
 * @param {'student'|'research'} mode
 * @returns {Array<{card, score, relevance, matched}>} 按相关度降序，最多 8 条
 */
export function matchPitfalls(query, cards, mode) {
  const qTerms = extractQueryTerms(query)
  if (qTerms.length === 0) return []
  const qLower = (query || '').toLowerCase()

  const results = []
  for (const card of cards) {
    if (!isPitfallCard(card, mode)) continue

    const title = (card.title || '').toLowerCase()
    const keywords = (card.keywords || []).map((k) => String(k).toLowerCase())
    const bodyParts = [card.content, card.source]
    if (card.negative) {
      for (const f of ['hypothesis', 'variables', 'method', 'failure', 'attribution', 'advice']) {
        if (card.negative[f]) bodyParts.push(card.negative[f])
      }
    }
    const body = bodyParts.filter(Boolean).join(' ').toLowerCase()

    let score = 0
    const matched = []
    const hitKeys = []

    // 正向：查询词元 -> 卡片（标题 3 分 / 关键词 2 分 / 正文 1 分）
    for (const q of qTerms) {
      const ql = q.toLowerCase()
      if (title.includes(ql)) {
        score += 3
        matched.push(q)
        hitKeys.push(ql)
        continue
      }
      if (keywords.some((k) => k.includes(ql) || ql.includes(k))) {
        score += 2
        matched.push(q)
        hitKeys.push(ql)
        continue
      }
      if (body.includes(ql)) {
        score += 1
        matched.push(q)
        hitKeys.push(ql)
        continue
      }
      // 宽松匹配：长中文复合词拆成二字词元（如「牛顿运动定律」命中「牛顿」「定律」）
      if (/^[\u4e00-\u9fa5]{4,}$/.test(q)) {
        let sub = 0
        const subs = []
        for (const b of bigramsOf(q)) {
          if (title.includes(b)) sub += 0.6
          else if (body.includes(b)) sub += 0.3
          else continue
          subs.push(b)
        }
        if (sub > 0) {
          score += Math.min(sub, 1.8)
          matched.push(...subs.slice(0, 3))
          hitKeys.push(ql)
        }
      }
    }

    // 反向：卡片关键词出现在查询文本中（未被正向命中覆盖时）
    for (const k of keywords) {
      if (k.length < 2 || !qLower.includes(k)) continue
      if (hitKeys.some((h) => h.includes(k) || k.includes(h))) continue
      score += 2
      matched.push(k)
      hitKeys.push(k)
    }

    if (score >= 2) {
      results.push({
        card,
        score,
        relevance: Math.min(0.99, score / 8),
        matched: [...new Set(matched)].slice(0, 5),
      })
    }
  }

  results.sort((a, b) => b.score - a.score)
  return results.slice(0, 8)
}

/**
 * 生成避坑备忘录文本（可一键复制）
 * @param {'student'|'research'} mode
 * @param {string} query 考试范围 / 新课题
 * @param {Array} matches matchPitfalls 的结果
 */
export function buildPitfallMemo(mode, query, matches) {
  const d = new Date()
  const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  const q = (query || '').trim()
  const lines = []

  if (mode === 'student') {
    lines.push('避坑备忘录 · 考试备考')
    lines.push(`考试范围：${q}`)
    lines.push(`生成时间：${dateStr}`)
    lines.push('')
    if (matches.length === 0) {
      lines.push('未匹配到相关坑星。')
      lines.push('提示：在星星卡片弹窗中可把易错知识点标记为「易错点」（坑星），下次避坑检查即可自动匹配。')
    } else {
      lines.push(`匹配到 ${matches.length} 颗相关坑星，考前请重点过一遍：`)
      lines.push('')
      matches.forEach((m, i) => {
        lines.push(
          `${i + 1}. ${m.card.title}（相关度 ${Math.round(m.relevance * 100)}% · 星系「${m.card.galaxy || '未分类'}」）`,
        )
        if (m.card.content) lines.push(`   摘要：${truncate(m.card.content, 120)}`)
        if (m.matched.length > 0) lines.push(`   关联词：${m.matched.join('、')}`)
      })
      lines.push('')
      lines.push('提示：在星图中可搜索或从避坑面板「定位」跳转到对应坑星，逐颗复习。')
    }
  } else {
    lines.push('避坑备忘录 · 新课题启动')
    lines.push(`新课题：${q}`)
    lines.push(`生成时间：${dateStr}`)
    lines.push('')
    if (matches.length === 0) {
      lines.push('未匹配到相关阴性星。')
      lines.push('提示：可通过顶栏「✦ 记录阴性结果」记录失败实验，下次开新课题即可自动匹配。')
    } else {
      lines.push(`匹配到 ${matches.length} 条相关阴性结果，开工前请逐条阅读失败教训：`)
      lines.push('')
      matches.forEach((m, i) => {
        const neg = m.card.negative || {}
        lines.push(
          `${i + 1}. ${m.card.title}（相关度 ${Math.round(m.relevance * 100)}% · 星系「${m.card.galaxy || '未分类'}」）`,
        )
        if (neg.hypothesis) lines.push(`   原假设：${truncate(neg.hypothesis, 100)}`)
        if (neg.failure) lines.push(`   失败现象：${truncate(neg.failure, 100)}`)
        if (neg.attribution) lines.push(`   归因：${truncate(neg.attribution, 100)}`)
        if (neg.advice) lines.push(`   避坑建议：${truncate(neg.advice, 100)}`)
        if (m.card.source) lines.push(`   来源：${truncate(m.card.source, 80)}`)
      })
      lines.push('')
      lines.push('提示：在星图中点击阴性星可查看完整复现清单，复现时逐项核对避免重走弯路。')
    }
  }
  return lines.join('\n')
}
