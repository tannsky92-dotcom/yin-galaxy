// 视图设置持久化：星系名称文字（字号/颜色）、卫星陨石环带开关、侧栏收起状态
// 存 localStorage（yin-galaxy:view:v1），两种模式共享，刷新保留；
// 与旧版 yin-galaxy:settings:v1 互不干扰，不清除旧键

const KEY = 'yin-galaxy:view:v1'

export const LABEL_FONT_MIN = 12
export const LABEL_FONT_MAX = 40

export const DEFAULT_UI_SETTINGS = {
  labelFontSize: 22, // 星系名称文字字号（12~40）
  labelColor: '#e2e8f0', // 星系名称文字颜色（纯色，无发光）
  showSatellites: true, // 主星卫星陨石环带 显示/隐藏
  sidebarCollapsed: false, // 左侧星系导航收起/展开
}

function clampFontSize(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return DEFAULT_UI_SETTINGS.labelFontSize
  return Math.max(LABEL_FONT_MIN, Math.min(LABEL_FONT_MAX, Math.round(n)))
}

export function loadUiSettings() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_UI_SETTINGS }
    const data = JSON.parse(raw)
    return {
      ...DEFAULT_UI_SETTINGS,
      ...data,
      labelFontSize: clampFontSize(data.labelFontSize),
      labelColor:
        typeof data.labelColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.labelColor)
          ? data.labelColor
          : DEFAULT_UI_SETTINGS.labelColor,
      showSatellites: data.showSatellites !== false,
      sidebarCollapsed: data.sidebarCollapsed === true,
    }
  } catch {
    return { ...DEFAULT_UI_SETTINGS }
  }
}

export function saveUiSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // 存储不可用时静默降级
  }
}
