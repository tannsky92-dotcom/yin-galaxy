import { useRef, useState } from 'react'
import { extractPdfText } from '../lib/pdfText.js'
import { SAMPLE_PAPERS } from '../lib/researchExtractor.js'

/**
 * 科研模式导入面板：上传论文 PDF（pdf.js 取文本）或使用示例论文
 * 文件状态：parsing 解析中 / ok 成功（附字符数）/ error 失败
 */
export default function PdfImportPanel({ onImport, onBack, hasExisting }) {
  const [files, setFiles] = useState([]) // { id, name, status, text?, error? }
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const addFiles = async (fileList) => {
    const pdfs = [...fileList].filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    )
    if (pdfs.length === 0) {
      setError('请选择 PDF 格式的论文文件')
      return
    }
    setError('')
    const entries = pdfs.map((f) => ({
      id: `${f.name}-${f.size}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: f.name,
      status: 'parsing',
    }))
    setFiles((prev) => [...prev, ...entries])

    for (let i = 0; i < pdfs.length; i++) {
      const entry = entries[i]
      try {
        const text = await extractPdfText(pdfs[i])
        if (!text || text.replace(/\s+/g, '').length < 80) {
          throw new Error('未能提取到有效文本（可能是扫描版 PDF）')
        }
        setFiles((prev) =>
          prev.map((f) => (f.id === entry.id ? { ...f, status: 'ok', text } : f)),
        )
      } catch (e) {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === entry.id ? { ...f, status: 'error', error: e.message || '解析失败' } : f,
          ),
        )
      }
    }
  }

  const removeFile = (id) => setFiles((prev) => prev.filter((f) => f.id !== id))

  const readyDocs = files.filter((f) => f.status === 'ok' && f.text)
  const parsing = files.some((f) => f.status === 'parsing')

  const submit = () => {
    if (readyDocs.length === 0) {
      setError('请先上传至少一篇可解析的论文 PDF')
      return
    }
    const ok = onImport(readyDocs.map((f) => ({ fileName: f.name, text: f.text })))
    if (!ok) setError('未能从文本中抽取科研要素，请尝试文本更完整的论文')
  }

  const useSample = () => {
    const ok = onImport(SAMPLE_PAPERS)
    if (!ok) setError('示例论文抽取失败，请重试')
  }

  return (
    <div className="h-full w-full flex items-center justify-center px-6 overflow-y-auto">
      <div className="glass w-full max-w-2xl p-8 my-8 animate-fade-in">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-100">上传论文 PDF</h2>
          <button
            onClick={onBack}
            className="text-sm text-slate-400 hover:text-glow transition-colors"
          >
            {hasExisting ? '← 返回星图' : '← 返回首页'}
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-5">
          支持多篇论文批量上传，pdf.js 本地提取文本后，AI
          将抽取研究问题、方法、结论与引用关系。
        </p>

        {/* 拖拽上传区 */}
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            addFiles(e.dataTransfer.files)
          }}
          className={`border-2 border-dashed rounded-2xl px-6 py-10 text-center cursor-pointer transition-all ${
            dragOver
              ? 'border-purple-300/60 bg-purple-400/10'
              : 'border-white/15 hover:border-purple-300/40 hover:bg-white/[0.03]'
          }`}
        >
          <div className="text-3xl mb-2">📄</div>
          <p className="text-sm text-slate-300">
            点击选择或拖拽论文 PDF 到此处<span className="text-slate-500">（可多选）</span>
          </p>
          <p className="text-xs text-slate-600 mt-1">文本版 PDF · 本地解析不上传服务器</p>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>

        {/* 文件列表 */}
        {files.length > 0 && (
          <div className="mt-4 space-y-2 max-h-40 overflow-y-auto pr-1">
            {files.map((f) => (
              <div
                key={f.id}
                className="flex items-center gap-3 bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5"
              >
                <span className="text-base shrink-0">
                  {f.status === 'parsing' ? '⏳' : f.status === 'ok' ? '✅' : '⚠️'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-200 truncate">{f.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {f.status === 'parsing' && '正在提取文本…'}
                    {f.status === 'ok' && `提取成功 · ${f.text.length.toLocaleString()} 字符`}
                    {f.status === 'error' && <span className="text-red-400">{f.error}</span>}
                  </p>
                </div>
                <button
                  onClick={() => removeFile(f.id)}
                  className="text-slate-600 hover:text-red-400 transition-colors shrink-0"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-sm text-red-400 mt-3">{error}</p>}

        <div className="flex items-center justify-between mt-5">
          <button
            onClick={useSample}
            className="text-sm text-slate-400 hover:text-purple-300 transition-colors underline underline-offset-4 decoration-slate-600"
          >
            使用示例论文（两篇互引，演示引文连线）
          </button>
          <button
            onClick={submit}
            disabled={parsing || readyDocs.length === 0}
            className="px-6 py-2.5 rounded-xl bg-purple-400/15 border border-purple-300/40 text-purple-300 text-sm font-medium hover:bg-purple-400/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {parsing
              ? '正在解析 PDF…'
              : `🔭 AI 抽取科研要素${readyDocs.length > 0 ? `（${readyDocs.length} 篇）` : ''}`}
          </button>
        </div>
      </div>
    </div>
  )
}
