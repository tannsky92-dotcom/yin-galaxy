// 本地 AI 科研抽取引擎（无需联网）：
// 章节识别 -> 研究问题/方法/结论句子抽取 -> 参考文献解析 -> 跨论文引文匹配
// 与 extractor.js 同为启发式规则引擎，抽取结果经用户勾选后再生成文献星

export const KIND_LABEL = {
  paper: '文献',
  question: '研究问题',
  method: '方法',
  conclusion: '结论',
  negative: '阴性结果',
}

export const KIND_COLOR = {
  paper: '#c084fc',
  question: '#7dd3fc',
  method: '#fbbf24',
  conclusion: '#4ade80',
  negative: '#b91c1c',
}

/* ---------- 基础文本工具 ---------- */

const STOP_WORDS = new Set([
  '我们', '你们', '他们', '这些', '那些', '可以', '可能', '进行', '通过', '以及',
  '并且', '但是', '因为', '所以', '因此', '然而', '虽然', '如果', '其中', '对于',
  '关于', '基于', '采用', '使用', '利用', '本文', '本研究', '本论文', '方法',
  '问题', '结果', '表明', '提出', '研究', '实验', '作为', '该', '能够',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'have', 'has', 'can', 'our', 'we', 'use', 'using', 'based', 'which', 'into',
])

// 中文停用字：用于把长词段切成有意义的术语
const STOP_CHARS = new Set(
  '的了在是和与及或一个有被把将对于从以由根如但然因此所那我们他她它可已正进行不没就只还而且并其之乎者也么吗呢吧啊又再很更最都全部各每某该此上下中里外为到过着又并并',
)

/** 中英文混合分句：先按行，再按中英文句读切分 */
function splitSentences(text) {
  const out = []
  for (const line of text.split(/\n+/)) {
    const segs = line.match(/[^。！？!?；;]+[。！？!?；;]?/g) || []
    for (const seg of segs) {
      // 英文句子：按「.!? + 空格」再切
      const parts = seg.split(/(?<=[.!?])\s+(?=[A-Z(\u4e00-\u9fa5])/)
      for (const p of parts) {
        const s = p.trim()
        if (s.length >= 8 && s.length <= 220) out.push(s)
      }
    }
  }
  return out
}

/** 从句子中提取关键词：停用词切块 + 停用字切段，长词优先、去子串 */
export function termsOf(sentence, max = 5) {
  const seen = new Set()
  const out = []
  const flush = (seg) => {
    if (seg.length >= 2 && seg.length <= 8 && !seen.has(seg)) {
      seen.add(seg)
      out.push(seg)
    }
  }

  for (const run of sentence.match(/[\u4e00-\u9fa5]+/g) || []) {
    // 先用通用词切块
    let blocks = [run]
    for (const w of STOP_WORDS) {
      if (!/^[\u4e00-\u9fa5]+$/.test(w)) continue
      blocks = blocks.flatMap((b) => b.split(w))
    }
    // 再按停用字切段
    for (const block of blocks) {
      let seg = ''
      for (const ch of block) {
        if (STOP_CHARS.has(ch)) {
          flush(seg)
          seg = ''
        } else seg += ch
      }
      flush(seg)
    }
  }

  for (const m of sentence.match(/[A-Za-z][A-Za-z0-9\-]{2,}/g) || []) {
    const key = m.toLowerCase()
    if (!STOP_WORDS.has(key) && !seen.has(key)) {
      seen.add(key)
      out.push(key)
    }
  }

  out.sort((a, b) => b.length - a.length)
  const picked = []
  for (const t of out) {
    if (!picked.some((p) => p.includes(t))) picked.push(t)
    if (picked.length >= max) break
  }
  return picked
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n) + '…' : s
}

/* ---------- 章节识别 ---------- */

const SECTION_PATTERNS = [
  // 摘要允许「摘要：正文同行」的紧凑写法，故不锚定行尾
  { key: 'abstract', re: /^(摘\s*要|Abstract)\s*[:：]?\s*/i },
  { key: 'intro', re: /^(\d+[\.、\s]*)?(引言|前言|绪论|Introduction)\s*$/i },
  { key: 'method', re: /^(\d+[\.、\s]*)?(研究方法|实验与方法|材料与方法|数据与方法|方法|Methods?|Methodology|Materials\s+and\s+Methods)\s*$/i },
  { key: 'result', re: /^(\d+[\.、\s]*)?(实验结果|结果与分析|实验结果与分析|结果|Results?)\s*$/i },
  { key: 'conclusion', re: /^(\d+[\.、\s]*)?(结论|结语|总结|讨论与结论|结论与展望|Conclusions?|Discussion)\s*$/i },
  { key: 'references', re: /^(参考文献|References|Bibliography)\s*$/i },
]

/** 按章节标题切分全文行 */
function buildSections(lines) {
  const sections = {
    head: [], abstract: [], intro: [], method: [], result: [], conclusion: [],
  }
  const refLines = []
  let current = 'head'

  for (const line of lines) {
    const t = line.trim()
    if (!t) continue
    if (t.length <= 40) {
      const hit = SECTION_PATTERNS.find((p) => p.re.test(t))
      if (hit) {
        current = hit.key
        // 标题与正文同行的紧凑写法（如「摘要：……」），保留行内剩余文本
        const inline = t.replace(hit.re, '').trim()
        if (inline && current !== 'references') sections[current].push(inline)
        continue
      }
    }
    if (current === 'references') refLines.push(t)
    else if (current === 'head') sections.head.push(t)
    else sections[current].push(t)
  }
  return { sections, refLines }
}

/* ---------- 论文元信息 ---------- */

const AFFILIATION_RE = /(大学|学院|研究所|研究院|实验室|研究中心|基金|项目|收稿|通信作者|作者简介|邮箱|@|通信地址|摘要|关键词)/

/** 从标题区推断论文标题与年份（年份优先取自标题区/摘要/引言，避免误取参考文献） */
function parseMeta(headLines, sections, allLines) {
  const candidates = headLines.filter(
    (l) => l.length >= 5 && l.length <= 80 && !AFFILIATION_RE.test(l) && !/^\d+$/.test(l),
  )
  // 标题通常是标题区最长的行
  const title =
    (candidates.slice().sort((a, b) => b.length - a.length)[0] ||
      headLines[0] ||
      allLines[0] || '未知文献').replace(/\s+/g, ' ').trim()

  const topText = [...headLines, ...sections.abstract, ...sections.intro].join('\n')
  let yearMatch = topText.match(/(19|20)\d{2}/)
  if (!yearMatch) {
    const bodyText = [...sections.method, ...sections.result, ...sections.conclusion].join('\n')
    yearMatch = bodyText.match(/(19|20)\d{2}/)
  }
  return { title, year: yearMatch ? Number(yearMatch[0]) : null }
}

function shortTitle(title) {
  const t = title.replace(/\s+/g, ' ').trim()
  return t.length > 10 ? t.slice(0, 10) + '…' : t
}

/* ---------- 三类要素抽取 ---------- */

const Q_SUBJECT = /(本文|本研究|本论文|本工作|本实验|本课题|this paper|this study|this work|we aim|we propose|we investigate|we present|research question|研究问题)/i
const Q_ACTION = /(提出|探讨|研究|分析|考察|关注|旨在|解决|设计|实现|构建|评估|探究|比较|验证|揭示|改进|propose|investigate|examine|explore|address|present|develop|evaluate|study|analyze|improve)/i
const M_RE = /(采用|使用|利用|借助|引入|构建|设计|训练|收集|发放|访谈|问卷|实验|仿真|消融|对比实验|数据集|基准|模型|算法|框架|网络|架构|损失函数|评价指标|we use|we employ|we adopt|we train|we collect|based on|dataset|benchmark|algorithm|framework|architecture|loss function|trained on)/i
const C_RE = /(表明|显示|证明|发现|说明|验证了|揭示|优于|提升|提高|降低|减少|显著|有效|可行|鲁棒|泛化|局限性|未来工作|未来研究|show that|shows|demonstrate|indicate|reveal|outperform|achieve|significant|effective|improve|future work)/i

function pickSentences(pool, test, max, scoreOf) {
  const scored = []
  const used = new Set()
  for (const { sentence, section } of pool) {
    if (!test(sentence) || used.has(sentence)) continue
    used.add(sentence)
    scored.push({ sentence, section, score: scoreOf(sentence, section) })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, max)
}

/** 抽取一篇论文的研究问题 / 方法 / 结论候选句 */
function extractItems(sections) {
  const pool = []
  for (const key of ['abstract', 'intro', 'method', 'result', 'conclusion']) {
    for (const sentence of splitSentences(sections[key].join('\n'))) {
      pool.push({ sentence, section: key })
    }
  }
  if (pool.length === 0) return []

  const items = []
  const taken = new Set()
  const push = (kind, picks, titleClean) => {
    for (const p of picks) {
      if (taken.has(p.sentence)) continue
      taken.add(p.sentence)
      const content = p.sentence
      items.push({
        kind,
        title: truncate(titleClean ? titleClean(content) : content, 26),
        content,
        source: `来自「${{ abstract: '摘要', intro: '引言', method: '方法', result: '结果', conclusion: '结论' }[p.section] || p.section}」章节`,
        keywords: termsOf(content),
        confidence: Math.min(0.98, 0.4 + p.score * 0.18),
        checked: true,
      })
    }
  }

  // 研究问题：主题句（本文…提出/研究…）或疑问句
  push(
    'question',
    pickSentences(
      pool.filter((p) => p.section === 'abstract' || p.section === 'intro'),
      (s) => (Q_SUBJECT.test(s) && Q_ACTION.test(s)) || /[?？]$/.test(s),
      3,
      (s, sec) =>
        (Q_SUBJECT.test(s) ? 2 : 0) + (Q_ACTION.test(s) ? 1.5 : 0) +
        (/[?？]$/.test(s) ? 1 : 0) + (sec === 'abstract' ? 0.8 : 0),
    ),
    (s) => s.replace(/^(本文|本研究|本论文|本工作|本实验|本课题)\s*/, ''),
  )

  // 方法：方法章节的句子 + 摘要/引言中的「本文采用…」
  push(
    'method',
    pickSentences(
      pool,
      (s, ) => M_RE.test(s),
      4,
      (s, sec) =>
        (sec === 'method' ? 2.5 : 0) + (Q_SUBJECT.test(s) ? 1.2 : 0) +
        (M_RE.test(s) ? 0.6 : 0),
    ),
  )

  // 结论：结论/结果章节的证据句
  push(
    'conclusion',
    pickSentences(
      pool.filter((p) => p.section === 'conclusion' || p.section === 'result' || p.section === 'abstract'),
      (s) => C_RE.test(s),
      3,
      (s, sec) => (sec === 'conclusion' ? 2.5 : sec === 'result' ? 1.5 : 0.5) + 0.5,
    ),
    (s) => s.replace(/^(实验)?(结果|分析|研究)?(表明|显示|证明|发现|说明)[，,：:]?\s*/, ''),
  )

  return items
}

/* ---------- 参考文献与引文匹配 ---------- */

/** 解析参考文献列表：[n] 或 n. 开头的条目，跨行合并 */
function parseRefEntries(refLines) {
  const entries = []
  let cur = null
  for (const line of refLines) {
    const m = line.match(/^\s*\[(\d{1,3})\]\s*(.*)$/) || line.match(/^\s*(\d{1,3})[\.、]\s*(.*)$/)
    if (m) {
      if (cur) entries.push(cur)
      cur = { key: Number(m[1]), raw: m[2].trim() }
    } else if (cur) {
      cur.raw += ' ' + line.trim()
    }
  }
  if (cur) entries.push(cur)
  return entries.map((e) => {
    const yearMatch = e.raw.match(/(19|20)\d{2}/)
    // 标题启发式：中文取《》内或 [J] 等文献类型标记前的部分；否则取去除编号后的主体
    let title = e.raw
    const cn = e.raw.match(/《([^》]+)》/)
    if (cn) title = cn[1]
    else {
      const cut = e.raw.split(/\[([JCMDSR]|J\/OL|EB\/OL)\]|\.\s*(期刊|学报|杂志)/)[0]
      if (cut && cut.trim().length >= 6) title = cut.trim()
    }
    return {
      key: e.key,
      raw: e.raw,
      title: truncate(title.replace(/\s+/g, ' ').trim(), 60),
      year: yearMatch ? Number(yearMatch[0]) : null,
    }
  })
}

/** 统计正文中各引用编号的出现次数（支持 [1] [1,2] [1-3]） */
function countInTextCitations(bodyText) {
  const counts = new Map()
  const re = /\[(\d{1,3})(?:\s*[,，\-–~]\s*(\d{1,3}))?\]/g
  let m
  while ((m = re.exec(bodyText)) !== null) {
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    const lo = Math.min(a, b)
    const hi = Math.max(a, b)
    for (let k = lo; k <= hi && k < lo + 20; k++) {
      counts.set(k, (counts.get(k) || 0) + 1)
    }
  }
  return counts
}

/** 归一化标题：小写、去空白与标点，用于引文匹配 */
function normTitle(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[^\u4e00-\u9fa5a-z0-9]+/g, '')
}

/** 参考文献条目是否指向某篇已上传论文（标题包含或词元重叠） */
function matchReference(entry, papers) {
  const refNorm = normTitle(entry.raw)
  if (refNorm.length < 8) return null
  let best = null
  let bestScore = 0
  for (const p of papers) {
    const tNorm = normTitle(p.title)
    if (tNorm.length < 6) continue
    let score = 0
    if (refNorm.includes(tNorm)) score = 1
    else {
      // 词元重叠：标题切成 2 字词元（中文）/ 单词（英文）
      const tokens = p.title.match(/[\u4e00-\u9fa5]{2}|[A-Za-z][A-Za-z0-9\-]{2,}/g) || []
      if (tokens.length > 0) {
        const hit = tokens.filter((t) => refNorm.includes(normTitle(t))).length
        score = hit / tokens.length
      }
    }
    if (score > bestScore) {
      bestScore = score
      best = p
    }
  }
  return bestScore >= 0.6 ? best.id : null
}

/* ---------- 主入口 ---------- */

/**
 * 从多篇论文文本中抽取科研要素
 * @param {Array<{fileName: string, text: string}>} docs
 * @returns {{papers, items, references}}
 */
export function extractResearch(docs) {
  const stamp = Date.now().toString(36)
  const papers = []
  const items = []
  const references = []

  docs.forEach((doc, di) => {
    const lines = doc.text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
    if (lines.length === 0) return

    const { sections, refLines } = buildSections(lines)
    const { title, year } = parseMeta(sections.head, sections, lines)
    const paper = {
      id: `paper-${stamp}-${di}`,
      fileName: doc.fileName,
      title,
      shortTitle: shortTitle(title),
      year,
    }
    papers.push(paper)

    // 研究问题 / 方法 / 结论
    for (const [i, it] of extractItems(sections).entries()) {
      items.push({
        id: `item-${stamp}-${di}-${i}`,
        paperId: paper.id,
        ...it,
      })
    }

    // 参考文献 + 正文引用计数
    const counts = countInTextCitations(
      lines.filter((l) => !refLines.includes(l)).join('\n'),
    )
    for (const [i, entry] of parseRefEntries(refLines).entries()) {
      references.push({
        id: `ref-${stamp}-${di}-${i}`,
        paperId: paper.id,
        ...entry,
        citations: counts.get(entry.key) || 0,
        matchedPaperId: null, // 全部论文解析完后统一匹配
      })
    }
  })

  // 跨论文引文匹配
  for (const ref of references) {
    ref.matchedPaperId = matchReference(ref, papers.filter((p) => p.id !== ref.paperId))
  }

  return { papers, items, references }
}

/**
 * 由勾选结果生成文献星与引文连线
 * @returns {{cards, citationLinks}}
 *  cards: 文献星（paper）+ 要素星（question/method/conclusion），字段兼容星图结构
 *  citationLinks: 论文之间的引文边 { source, target, weight }
 */
export function buildResearchGalaxy(papers, checkedItems, references) {
  const cards = []
  const paperCardId = new Map()

  for (const p of papers) {
    const id = `star-p-${p.id}`
    paperCardId.set(p.id, id)
    cards.push({
      id,
      title: p.shortTitle,
      content: `${p.title}${p.year ? `（${p.year}）` : ''}`,
      source: p.fileName,
      keywords: termsOf(p.title, 6),
      type: 'paper',
      kind: 'paper',
      galaxy: p.shortTitle,
      paperId: p.id,
      stability: 365,
      lastReview: Date.now(),
      reviews: 0,
    })
  }

  for (const it of checkedItems) {
    const paper = papers.find((p) => p.id === it.paperId)
    if (!paper) continue
    cards.push({
      id: `star-${it.id}`,
      title: it.title,
      content: it.content,
      source: `${paper.title} · ${it.source}`,
      keywords: it.keywords || [],
      type: it.kind,
      kind: it.kind,
      galaxy: paper.shortTitle,
      paperId: paper.id,
      stability: 365,
      lastReview: Date.now(),
      reviews: 0,
    })
  }

  // 引文连线：论文星 -> 被引论文星
  const citationLinks = []
  const seen = new Set()
  for (const ref of references) {
    if (!ref.matchedPaperId) continue
    const source = paperCardId.get(ref.paperId)
    const target = paperCardId.get(ref.matchedPaperId)
    if (!source || !target || source === target) continue
    const key = source < target ? `${source}~${target}` : `${target}~${source}`
    const prev = seen.has(key) ? citationLinks.find((l) => l._key === key) : null
    if (prev) {
      prev.weight = Math.min(5, prev.weight + 1)
    } else {
      seen.add(key)
      citationLinks.push({ _key: key, source, target, weight: Math.min(5, 2 + ref.citations) })
    }
  }
  for (const l of citationLinks) delete l._key

  return { cards, citationLinks }
}

/* ---------- 阴性结果（结构化上传） ---------- */

/** 阴性结果结构化表单字段定义 */
export const NEGATIVE_FIELDS = [
  { key: 'hypothesis', label: '假设', required: true, rows: 2, placeholder: '当初预期会发生什么？例如：增大 batch size 应能提升收敛精度' },
  { key: 'variables', label: '变量', required: false, rows: 2, placeholder: '关键变量与取值：数据集 / 超参数 / 环境 / 对照组…' },
  { key: 'method', label: '方法', required: true, rows: 3, placeholder: '实验步骤与做法，尽量写到可复现的程度' },
  { key: 'failure', label: '失败现象', required: true, rows: 3, placeholder: '实际观察到了什么？指标 / 报错 / 异常表现' },
  { key: 'attribution', label: '归因', required: false, rows: 2, placeholder: '分析失败的原因：假设不成立？变量失控？方法缺陷？' },
  { key: 'advice', label: '避坑建议', required: false, rows: 2, placeholder: '给后来者的建议：哪些弯路可以避开' },
]

/** 由结构化阴性结果自动生成复现清单（逐项可勾选） */
export function buildReproChecklist(neg) {
  const steps = []
  if (neg.hypothesis) steps.push(`确认待验证假设：${neg.hypothesis}`)
  if (neg.variables) steps.push(`核对变量与实验条件：${neg.variables}`)
  if (neg.method) steps.push(`按原方法逐步复现：${neg.method}`)
  if (neg.failure) steps.push(`观察是否重现失败现象：${neg.failure}`)
  if (neg.attribution) steps.push(`检验失败归因是否成立：${neg.attribution}`)
  if (neg.advice) steps.push(`落实避坑建议并记录差异：${neg.advice}`)
  return steps.map((text) => ({ text, done: false }))
}

/**
 * 由阴性结果表单生成卡片（挂接到文献星则继承其 galaxy / paperId，
 * 结构连线会自动把它挂到文献星上）
 * @param {object} form 表单值 { title, hypothesis, variables, method, failure, attribution, advice }
 * @param {object|null} paperCard 挂接的文献星卡片（kind === 'paper'），可为 null
 */
export function buildNegativeCard(form, paperCard) {
  const stamp = Date.now().toString(36)
  const rand = Math.random().toString(36).slice(2, 6)
  const negative = {
    hypothesis: form.hypothesis.trim(),
    variables: form.variables.trim(),
    method: form.method.trim(),
    failure: form.failure.trim(),
    attribution: form.attribution.trim(),
    advice: form.advice.trim(),
  }
  const title =
    form.title.trim() ||
    (negative.hypothesis.length > 18 ? negative.hypothesis.slice(0, 18) + '…' : negative.hypothesis)
  return {
    id: `star-neg-${stamp}-${rand}`,
    title,
    content: negative.failure,
    source: paperCard ? `阴性结果 · 挂接《${paperCard.content || paperCard.title}》` : '阴性结果 · 未挂接文献',
    keywords: termsOf(`${negative.hypothesis} ${negative.method} ${negative.failure}`, 6),
    type: 'negative',
    kind: 'negative',
    galaxy: paperCard ? paperCard.galaxy || '未分类' : '阴性结果',
    paperId: paperCard ? paperCard.paperId : null,
    negative: { ...negative, checklist: buildReproChecklist(negative) },
    stability: 365,
    lastReview: Date.now(),
    reviews: 0,
  }
}

/* ---------- 示例论文（两篇互引，用于演示） ---------- */

export const SAMPLE_PAPERS = [
  {
    fileName: '示例论文A·深度残差网络的图像去噪研究.txt',
    text: `基于深度残差网络的图像去噪方法研究
张明远 李思涵
清华大学智能视觉实验室，北京 100084
收稿日期：2025-03-12

摘要
图像去噪是计算机视觉领域的基础问题。针对传统滤波方法在强噪声下细节丢失严重的问题，本文提出一种基于深度残差网络的图像去噪方法。该方法通过残差学习直接预测噪声分量，并引入多尺度特征融合模块提升纹理恢复能力。在多个公开数据集上的实验结果表明，该方法在峰值信噪比指标上显著优于传统方法，验证了残差结构在低层视觉任务中的有效性。

关键词：图像去噪；残差网络；深度学习

1 引言
真实场景采集的图像不可避免地受到噪声污染。图像去噪旨在从观测图像中恢复干净的潜在图像，是图像复原领域的基础问题。传统方法如BM3D依赖手工先验，在强噪声下性能有限[3]。残差学习的提出缓解了深层网络退化问题[2]。王晨旭等将注意力机制引入图像去噪并提升了纹理恢复质量[1]。然而，强噪声下的细节恢复仍然困难。本文研究如何利用残差结构缓解深层网络退化问题，并提出一种面向图像去噪的深度残差网络。我们关注两个问题：残差学习能否提升去噪精度？多尺度特征融合对纹理恢复有何作用？

2 方法
本文采用残差学习框架，将网络目标从重建干净图像改为预测噪声残差[2]。我们使用包含跳跃连接的编码解码结构，在三个尺度上提取特征并引入多尺度特征融合模块。训练阶段采用Adam优化器，损失函数为预测噪声与真实噪声的均方误差。我们收集BSD400数据集作为训练集，使用Set12与BSD68作为测试基准，并加入高斯白噪声进行对比实验。

3 实验结果
实验结果表明，本文方法在BSD68测试集上的峰值信噪比达到30.2dB，较BM3D提升1.1dB。消融实验显示多尺度特征融合模块带来0.4dB的增益，验证了该模块的有效性。可视化结果说明该方法在纹理区域恢复了更丰富的细节。

4 结论
本文提出一种基于深度残差网络的图像去噪方法。结果表明，残差学习能够显著缓解深层网络退化，多尺度特征融合有效提升纹理恢复质量。未来工作将探索该方法在真实噪声建模中的扩展。

参考文献
[1] 王晨旭, 刘一凡. 注意力机制在图像去噪中的应用研究[J]. 计算机学报, 2024, 47(3): 512-525.
[2] He K, Zhang X, Ren S, et al. Deep residual learning for image recognition[C]. CVPR, 2016: 770-778.
[3] 陈立群. 数字图像复原技术综述[J]. 自动化学报, 2019, 45(7): 1201-1213.`,
  },
  {
    fileName: '示例论文B·注意力机制在图像去噪中的应用.txt',
    text: `注意力机制在图像去噪中的应用研究
王晨旭 刘一凡
北京大学信息科学学院，北京 100871
收稿日期：2024-06-20

摘要
注意力机制能够引导网络聚焦于关键特征，已在高层视觉任务中取得成功。针对去噪网络对纹理区域关注不足的问题，本文探讨将通道注意力与空间注意力引入图像去噪框架。我们设计了一种双分支注意力去噪网络，并以残差去噪网络作为基线模型进行对比。实验结果表明，注意力机制能够显著提升去噪网络在纹理区域的恢复质量，证明了特征重标定对低层视觉任务的价值。

关键词：注意力机制；图像去噪；特征重标定

1 引言
图像去噪旨在从含噪观测中恢复干净图像。主流深度去噪方法在平滑区域表现良好，但在纹理密集区域仍易产生过度平滑。张明远等提出的深度残差去噪网络验证了残差结构的有效性[1]。通道注意力的思想源自SENet[2]。特征重标定方法已被广泛用于图像复原任务[3]。本文研究通道注意力与空间注意力在图像去噪任务中的作用，并探讨其与残差结构的结合方式。我们关注的核心问题是：注意力模块能否在不显著增加计算量的前提下提升去噪性能？

2 方法
本文采用双分支网络架构，分别在编码器后插入通道注意力模块与空间注意力模块[2]。我们使用残差去噪网络作为基线模型，该基线借鉴了深度残差网络的残差学习框架[1]。训练采用Adam优化器与均方误差损失函数，在BSD400数据集上训练，并在Set12与BSD68基准上进行对比实验与消融实验。

3 实验结果
实验结果表明，引入双分支注意力后峰值信噪比提升0.6dB，且参数量仅增加8%。消融实验显示空间注意力对纹理区域的改善最为明显。对比结果说明注意力机制在计算开销与性能提升之间取得了良好平衡。

4 结论
本文探讨了注意力机制在图像去噪中的应用。结果表明，通道与空间注意力能够显著提升纹理恢复质量，且计算开销可控。未来研究将探索自适应注意力与真实噪声建模的结合。

参考文献
[1] 张明远, 李思涵. 基于深度残差网络的图像去噪方法研究[J]. 计算机学报, 2025, 48(2): 301-314.
[2] Hu J, Shen L, Sun G. Squeeze-and-excitation networks[C]. CVPR, 2018: 7132-7141.
[3] 赵子轩, 孙悦. 图像复原中的特征重标定方法综述[J]. 软件学报, 2023, 34(5): 2105-2122.`,
  },
]
