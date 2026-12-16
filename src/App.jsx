import { useState } from 'react'
import ModeSelect from './components/ModeSelect.jsx'
import StudentMode from './components/StudentMode.jsx'
import ResearchMode from './components/ResearchMode.jsx'

export default function App() {
  const [mode, setMode] = useState(null)

  return (
    <div className="h-full w-full relative overflow-hidden">
      {/* key 变化 -> 整个视图重挂载，播放模式切换入场动画 */}
      <div key={mode ?? 'home'} className="h-full w-full relative animate-mode-in">
        {mode === null && <ModeSelect onSelect={setMode} />}
        {mode === 'student' && <StudentMode onBack={() => setMode(null)} />}
        {mode === 'research' && <ResearchMode onBack={() => setMode(null)} />}
      </div>
    </div>
  )
}
