import StarField from './StarField.jsx'

const MODES = [
  {
    id: 'student',
    title: '学生模式',
    subtitle: '课程笔记 · 备考复习',
    desc: '导入课堂笔记，AI 抽取知识点卡片，点亮属于你的知识星图。每颗星按艾宾浩斯遗忘曲线衰减亮度，及时复习，重新点亮。',
    tags: ['知识点抽取', '记忆星图', '遗忘曲线', '时间快进', '主动避坑'],
    accent: 'from-sky-400/25 to-transparent',
    ring: 'hover:border-sky-300/50 hover:shadow-[0_0_40px_rgba(125,211,252,0.15)]',
  },
  {
    id: 'research',
    title: '科研模式',
    subtitle: '文献综述 · 研究脉络',
    desc: '上传论文 PDF，AI 抽取研究问题、方法、结论与引用关系，渲染文献星图，引文自动画连线。',
    tags: ['PDF 解析', '要素抽取', '引文连线', '关联线自建', '主动避坑'],
    accent: 'from-purple-400/20 to-transparent',
    ring: 'hover:border-purple-300/40 hover:shadow-[0_0_40px_rgba(192,132,252,0.12)]',
  },
]

export default function ModeSelect({ onSelect }) {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center relative">
      <StarField />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 50% 42%, rgba(56,89,199,0.16), transparent 70%)',
        }}
      />

      <div className="relative z-10 text-center mb-12 animate-fade-in">
        <p className="text-stardust/70 tracking-[0.5em] text-sm mb-4">YIN GALAXY</p>
        <h1 className="text-5xl md:text-6xl font-bold text-glow text-slate-100 mb-4">
          阴性星系
        </h1>
        <p className="text-slate-400 max-w-xl mx-auto leading-relaxed">
          每一个知识点都是一颗星。学习点亮它们，遗忘让它们黯淡——
          <br />
          在记忆消失之前，重新点亮你的星系。
        </p>
      </div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-3xl px-6">
        {MODES.map((m, i) => (
          <button
            key={m.id}
            onClick={() => onSelect(m.id)}
            className={`glass group text-left p-7 transition-all duration-300 animate-fade-in ${m.ring}`}
            style={{ animationDelay: `${0.15 + i * 0.12}s` }}
          >
            <div
              className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${m.accent} opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none`}
            />
            <div className="relative">
              <div className="flex items-baseline justify-between mb-1">
                <h2 className="text-2xl font-semibold text-slate-100">{m.title}</h2>
              </div>
              <p className="text-xs text-slate-500 mb-4">{m.subtitle}</p>
              <p className="text-sm text-slate-400 leading-relaxed mb-5">{m.desc}</p>
              <div className="flex flex-wrap gap-2">
                {m.tags.map((t) => (
                  <span
                    key={t}
                    className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-slate-400"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </button>
        ))}
      </div>

      <p className="relative z-10 mt-12 text-xs text-slate-600 animate-fade-in" style={{ animationDelay: '0.5s' }}>
        选择一种模式，开始点亮你的星系
      </p>
    </div>
  )
}
