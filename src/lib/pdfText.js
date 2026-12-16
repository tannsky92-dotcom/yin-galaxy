// pdf.js 文本提取：读取 PDF 文件并按「视觉行」重组文本
// 按 y 坐标分行、按 x 排序，保留章节标题的独立行结构，便于后续章节识别

import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/**
 * 提取单个 PDF 文件的纯文本
 * @param {File|ArrayBuffer} input PDF 文件或缓冲区
 * @returns {Promise<string>} 按行重组的文本
 */
export async function extractPdfText(input) {
  const data = input instanceof ArrayBuffer ? input : await input.arrayBuffer()
  const doc = await pdfjs.getDocument({ data }).promise
  const pages = []

  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      pages.push(itemsToLines(content.items))
    }
  } finally {
    await doc.destroy()
  }

  return pages
    .map((lines) => lines.join('\n'))
    .join('\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 将 pdf.js 文本项按 y 坐标（容差 2）聚成视觉行，行内按 x 排序 */
function itemsToLines(items) {
  const rows = []
  for (const it of items) {
    const str = typeof it.str === 'string' ? it.str : ''
    if (!str.trim()) continue
    const x = it.transform[4]
    const y = it.transform[5]
    let row = rows.find((r) => Math.abs(r.y - y) < 2)
    if (!row) {
      row = { y, parts: [] }
      rows.push(row)
    }
    row.parts.push({ x, str })
  }
  rows.sort((a, b) => b.y - a.y) // PDF y 轴向上：先按从上到下
  return rows.map((r) =>
    r.parts
      .sort((a, b) => a.x - b.x)
      .map((p) => p.str)
      .join(' ')
      .replace(/\s+([,.;:，。；：、)）])/g, '$1')
      .trim(),
  ).filter(Boolean)
}
