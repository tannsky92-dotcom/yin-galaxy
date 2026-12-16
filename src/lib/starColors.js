// 星图配色规则（颜色只由 类型 / galaxy 决定，纯函数、刷新不变）：
// - 两种模式：知识星/文献星/要素星按 galaxy（学科/课题）从固定色板取色，
//   按 galaxy 创建顺序（首次出现顺序）依次取色，刷新不变
// - trap 坑星 / 阴性星恒为暗红（纹理定义在 ForceGalaxy）

/** 固定 galaxy 色板：12 色，互不相同，且均与阴性暗红有明显区分 */
export const GALAXY_PALETTE = [
  '#7dd3fc', // 天青
  '#c084fc', // 紫
  '#fbbf24', // 琥珀
  '#4ade80', // 绿
  '#f472b6', // 粉
  '#60a5fa', // 蓝
  '#fb923c', // 橙
  '#2dd4bf', // 青绿
  '#a3e635', // 黄绿
  '#e879f9', // 品红
  '#38bdf8', // 亮蓝
  '#facc15', // 金黄
]

/** 阴性星暗红（与学生模式 trap 星同系） */
export const NEGATIVE_COLOR = '#b91c1c'

/** 字符串确定性哈希（同输入恒同输出，不依赖 Math.random） */
function hashString(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

/** 按索引从固定色板取色（超出长度循环取色） */
export function galaxyColorAt(index) {
  const n = GALAXY_PALETTE.length
  return GALAXY_PALETTE[((index % n) + n) % n]
}

/**
 * 按创建顺序为 galaxy 分配固定颜色：
 * @param {string[]} orderedNames 按首次出现（创建）顺序排列的 galaxy 名
 * @returns {Object<string, string>} galaxy 名 -> 色板颜色
 * 卡片顺序持久化于 localStorage，故分配结果刷新/重启不变
 */
export function buildGalaxyColorMap(orderedNames) {
  const map = {}
  orderedNames.forEach((name, i) => {
    map[name] = galaxyColorAt(i)
  })
  return map
}

/** galaxy 名 -> 固定色板中的颜色（哈希兜底，用于未登记在顺序表中的 galaxy） */
export function galaxyColorOf(galaxy) {
  const name = galaxy || '未分类'
  return GALAXY_PALETTE[hashString(name) % GALAXY_PALETTE.length]
}

export function hexToRgb(hex) {
  const m = hex.replace('#', '')
  return {
    r: parseInt(m.slice(0, 2), 16),
    g: parseInt(m.slice(2, 4), 16),
    b: parseInt(m.slice(4, 6), 16),
  }
}
