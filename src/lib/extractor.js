// 本地 AI 知识点抽取引擎（无需联网）：
// 分句 -> 术语识别（中文词段 + 英文术语）-> 词频/信号词打分 -> 去重 -> 候选关键词列表
// 候选列表经用户勾选后，再由 buildCardsFromCandidates 生成知识点卡片

import { INITIAL_STABILITY } from './ebbinghaus.js'

const SIGNAL_RE =
  /(是指|即是|定义为|叫做|称为|定理|定律|公式|定义|概念|因为|所以|因此|由于|然而|但是|如果|则|特点|作用|意义|原因|结果|条件|方法|规律|原理)/

const STOP_CHARS = new Set(
  '的了在是和与及或一个有被把将对于从以由根如但然因此所这那我们他她它可已正进行不没就只还而且并其之乎者也么吗呢吧啊又再很更最都全部各每某该此上下中里外为到过着',
)

const TERM_RE = /[\u4e00-\u9fa5]{2,10}|[A-Za-z][A-Za-z0-9\-]{1,}/g

function splitSentences(text) {
  const raw = text.match(/[^。！？!?；;\n]+[。！？!?；;]?/g) || []
  return raw.map((s) => s.trim()).filter((s) => s.length >= 8 && s.length <= 160)
}

function trimStopEdges(t) {
  let start = 0
  let end = t.length
  while (start < end && STOP_CHARS.has(t[start])) start++
  while (end > start && STOP_CHARS.has(t[end - 1])) end--
  return t.slice(start, end)
}

function isChinese(t) {
  return /^[\u4e00-\u9fa5]+$/.test(t)
}

function makeSnippet(sentence, term) {
  const idx = sentence.indexOf(term)
  if (idx < 0) return sentence.slice(0, 60)
  const start = Math.max(0, idx - 16)
  const end = Math.min(sentence.length, idx + term.length + 44)
  return (
    (start > 0 ? '…' : '') + sentence.slice(start, end) + (end < sentence.length ? '…' : '')
  )
}

/** 按停用词切分句子，得到用于星系聚类的词段 */
function clusterTerms(sentence) {
  const out = []
  const runs = sentence.match(/[\u4e00-\u9fa5]+/g) || []
  for (const run of runs) {
    let seg = ''
    for (const ch of run) {
      if (STOP_CHARS.has(ch)) {
        if (seg.length >= 2) out.push(seg)
        seg = ''
      } else {
        seg += ch
      }
    }
    if (seg.length >= 2) out.push(seg)
  }
  const latin = sentence.match(/[A-Za-z][A-Za-z0-9\-]{1,}/g) || []
  out.push(...latin.map((t) => t.toLowerCase()))
  return out
}

/**
 * 为候选关键词建议所属星系（主题聚类）
 * 规则：来源句词段重叠 >= 2 则归入同一簇，簇名取最高频词段；用户可后续修改
 */
function suggestGalaxies(candidates) {
  const tokenSets = candidates.map((c) => new Set(clusterTerms(c.sentence || '')))
  const clusters = []

  candidates.forEach((c, i) => {
    const ts = tokenSets[i]
    if (ts.size === 0) return
    let best = null
    let bestOv = 1 // 需要 >= 2 个共同词段
    for (const cl of clusters) {
      let ov = 0
      for (const t of ts) if (cl.grams.has(t)) ov++
      if (ov >= 2 && ov > bestOv) {
        best = cl
        bestOv = ov
      }
    }
    if (best) {
      best.members.push(i)
      for (const t of ts) {
        best.grams.add(t)
        best.freq.set(t, (best.freq.get(t) || 0) + 1)
      }
    } else {
      clusters.push({
        grams: new Set(ts),
        freq: new Map([...ts].map((t) => [t, 1])),
        members: [i],
      })
    }
  })

  // 单成员簇并入最相似簇（重叠 >= 1）
  for (const cl of clusters) {
    if (cl.members.length !== 1) continue
    let best = null
    let bestOv = 0
    for (const other of clusters) {
      if (other === cl || other.members.length === 0) continue
      let ov = 0
      for (const t of cl.grams) if (other.grams.has(t)) ov++
      if (ov > bestOv) {
        best = other
        bestOv = ov
      }
    }
    if (best && bestOv >= 1) {
      const idx = cl.members[0]
      best.members.push(idx)
      for (const t of cl.grams) {
        best.grams.add(t)
        best.freq.set(t, (best.freq.get(t) || 0) + 1)
      }
      cl.members = []
    }
  }

  // 命名：最高频词段（同频取更短者）
  for (const cl of clusters) {
    if (cl.members.length === 0) continue
    let name = null
    let bestF = 0
    for (const [t, f] of cl.freq) {
      if (f > bestF || (f === bestF && name && t.length < name.length)) {
        name = t
        bestF = f
      }
    }
    const galaxy = (name || '未分类').slice(0, 8)
    for (const i of cl.members) candidates[i].galaxy = galaxy
  }

  for (const c of candidates) if (!c.galaxy) c.galaxy = '未分类'
}

/**
 * 从笔记文本中抽取候选关键词列表（不直接生成卡片）
 * @returns {{candidates: Array, stats: {sentences: number}}}
 * candidate: { id, term, confidence(0~1), snippet, sentence, checked, manual }
 */
export function extractCandidates(text, maxCandidates = 30) {
  const sentences = splitSentences(text)
  if (sentences.length === 0) return { candidates: [], stats: { sentences: 0 } }

  // 收集术语：词频 + 信号句次数 + 首次出现句子
  const termInfo = new Map()
  sentences.forEach((s, idx) => {
    const hasSignal = SIGNAL_RE.test(s)
    const terms = s.match(TERM_RE) || []
    for (let t of terms) {
      if (isChinese(t)) {
        t = trimStopEdges(t)
        if (t.length < 2) continue
        let stopCount = 0
        for (const ch of t) if (STOP_CHARS.has(ch)) stopCount++
        if (stopCount / t.length > 0.35) continue
      }
      const key = isChinese(t) ? t : t.toLowerCase()
      const info = termInfo.get(key) || { freq: 0, signal: 0, sentenceIdx: idx }
      info.freq += 1
      if (hasSignal) info.signal += 1
      termInfo.set(key, info)
    }
  })

  // 打分
  const scored = [...termInfo.entries()].map(([term, info]) => {
    let score = info.freq + info.signal * 0.8
    if (!isChinese(term)) score += 0.6 // 英文术语通常是明确概念
    score += Math.min(term.length, 6) * 0.12 // 适度奖励更完整的词
    return { term, score, ...info }
  })
  scored.sort((a, b) => b.score - a.score || a.sentenceIdx - b.sentenceIdx)

  const maxScore = scored[0]?.score || 1

  // 去重：与已选词存在包含关系则跳过
  const picked = []
  for (const item of scored) {
    if (picked.length >= maxCandidates) break
    const dup = picked.some(
      (p) => p.term.includes(item.term) || item.term.includes(p.term),
    )
    if (!dup) picked.push(item)
  }

  const candidates = picked.map((p, i) => {
    const sentence = sentences[p.sentenceIdx]
    return {
      id: `cand-${i}-${Date.now().toString(36)}`,
      term: p.term,
      confidence: Math.min(0.99, Math.max(0.08, p.score / maxScore)),
      snippet: makeSnippet(sentence, p.term),
      sentence,
      checked: true,
      manual: false,
      galaxy: '未分类',
    }
  })

  // AI 星系建议：按主题聚类
  suggestGalaxies(candidates)

  return { candidates, stats: { sentences: sentences.length } }
}

/**
 * 由勾选的候选关键词生成知识点卡片
 * 卡片字段兼容旧星图结构（title/content/keywords/stability/lastReview/reviews），
 * 并新增 source（来源段落）
 * @param {Array} checkedCandidates 勾选的候选
 * @param {Array} [allCandidates] 全部候选，用于共现关键词（星座连线）
 */
export function buildCardsFromCandidates(checkedCandidates, allCandidates = checkedCandidates) {
  const stamp = Date.now().toString(36)
  return checkedCandidates.map((c, i) => {
    // 关键词 = 自身术语 + 在同一来源句中共现的其他候选术语
    const coTerms = c.sentence
      ? allCandidates
          .filter((o) => o.id !== c.id && o.term && c.sentence.includes(o.term))
          .map((o) => o.term.toLowerCase())
      : []
    return {
      id: `kp-${stamp}-${i}`,
      title: c.term,
      content: c.snippet || c.term,
      source: c.sentence || (c.manual ? '手动添加' : ''),
      keywords: [c.term.toLowerCase(), ...coTerms],
      type: 'knowledge',
      galaxy: c.galaxy || '默认星系',
      paragraph: c.paragraph || '默认段落',
      stability: INITIAL_STABILITY,
      lastReview: Date.now(), // 真实时间：从导入时刻开始按本机时间衰减
      reviews: 0,
    }
  })
}

/**
 * 兼容旧卡片：补齐 source/type/galaxy/paragraph 等新增字段，不改动原有数据
 * - 旧数据无星系/「未分类」-> 归入「默认星系」；无段落 -> 归入「默认段落」
 * - lastReview 为毫秒时间戳（> 1e10 视为合法）；旧的小数值由调用方在读取时迁移
 */
export function normalizeCard(card) {
  const merged = {
    source: '',
    reviews: 0,
    keywords: [],
    type: 'knowledge',
    galaxy: '默认星系',
    paragraph: '默认段落',
    ...card,
  }
  return {
    ...merged,
    source: merged.source ?? merged.content ?? '',
    type: merged.type === 'trap' ? 'trap' : 'knowledge',
    galaxy: merged.galaxy && merged.galaxy !== '未分类' ? merged.galaxy : '默认星系',
    paragraph: merged.paragraph || '默认段落',
    stability:
      typeof merged.stability === 'number' && merged.stability > 0
        ? merged.stability
        : INITIAL_STABILITY,
    lastReview:
      typeof merged.lastReview === 'number' && merged.lastReview > 1e10
        ? merged.lastReview
        : Date.now(),
  }
}

export const SAMPLE_NOTE = `
艾宾浩斯遗忘曲线描述了人类大脑遗忘新知识的规律。遗忘在学习之后立即开始，最初遗忘速度很快，随后逐渐减慢。
德国心理学家赫尔曼·艾宾浩斯通过无意义音节实验发现，学习20分钟后记忆保持率约为58%，1天后降至约33%，6天后仅剩约25%。
间隔重复是对抗遗忘最有效的方法。在即将遗忘的时间点进行复习，可以显著延长记忆的保持时间。
光合作用是植物利用光能将二氧化碳和水转化为葡萄糖和氧气的过程。光合作用主要发生在叶绿体中，分为光反应和暗反应两个阶段。
光反应阶段在类囊体薄膜上进行，水被分解并释放氧气，同时生成ATP和NADPH。暗反应又称卡尔文循环，在叶绿体基质中固定二氧化碳并合成有机物。
牛顿第一定律指出，物体在不受外力作用时将保持静止或匀速直线运动状态。牛顿第二定律的公式为F=ma，即物体的加速度与合外力成正比，与质量成反比。
牛顿第三定律说明作用力与反作用力大小相等、方向相反，且作用在同一条直线上。
细胞是生物体结构和功能的基本单位。细胞膜的主要功能是控制物质进出细胞，线粒体是细胞进行有氧呼吸的主要场所，被称为细胞的动力工厂。
`
