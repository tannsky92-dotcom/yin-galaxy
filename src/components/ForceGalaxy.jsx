import {
  useMemo,
  useRef,
  useCallback,
  useState,
  useEffect,
  forwardRef,
  useImperativeHandle,
} from 'react'
import ForceGraph3D from 'react-force-graph-3d'
import * as THREE from 'three'
import { retention } from '../lib/ebbinghaus.js'
import { galaxyColorOf, hexToRgb } from '../lib/starColors.js'

/**
 * 3D 力导向星图（react-force-graph-3d）
 * - 拖拽节点 / 旋转视角 / 滚轮缩放 / 点击弹窗
 * - 星系聚类：同 galaxy 节点被拉向各自锚点，空间显示星系名标签
 *   （标签字号 12~40、颜色可选，纯色无发光，设置存 localStorage）
 * - 每颗主星带卫星陨石环带：虚线椭圆轨道 + 小点慢转，比主星暗、不发光，
 *   可显示/隐藏，节点多时自动减少卫星数量
 * - 视觉：星云渐变 + 星尘粒子、节点外发光、hover 光环、选中放大、连线流光
 * - 对外暴露 flyToNode / flyToGalaxy / flash（搜索定位、星系聚焦）
 */

/* ---------- 纹理工厂 ---------- */

function makeRadialTexture(inner, outer) {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(canvas)
}

/**
 * 星星配色（颜色只由 类型 / galaxy 决定，刷新不变）：
 * - 两种模式：知识星/文献星/要素星按 galaxy 取固定色板颜色（按创建顺序分配）
 * - 学生模式 trap 坑星、科研模式阴性星恒为暗红
 */
const STAR_COLORS = {
  knowledge: {
    core: 'rgba(255,255,255,0.95)',
    mid: 'rgba(150,200,255,0.85)',
    outer: 'rgba(70,130,240,0.3)',
    spike: '200,228,255',
  },
  trap: {
    core: 'rgba(255,240,240,0.95)',
    mid: 'rgba(220,60,50,0.8)',
    outer: 'rgba(120,20,20,0.28)',
    spike: '255,130,120',
  },
  negative: {
    core: 'rgba(255,236,236,0.92)',
    mid: 'rgba(185,28,28,0.82)',
    outer: 'rgba(90,12,12,0.3)',
    spike: '255,120,110',
  },
}

/** 由 galaxy 色板 hex 生成星星配色（白核 + 主色 + 暗化外圈） */
function specFromHex(hex) {
  const { r, g, b } = hexToRgb(hex)
  const lift = (v) => Math.min(255, v + 70)
  return {
    core: 'rgba(255,255,255,0.95)',
    mid: `rgba(${r},${g},${b},0.85)`,
    outer: `rgba(${r},${g},${b},0.3)`,
    spike: `${lift(r)},${lift(g)},${lift(b)}`,
  }
}

/** 节点 -> 纹理键：坑星/阴性星固定暗红，其余按 galaxy 色（创建顺序色板） */
function nodeTexKey(node, mode, galaxyColors) {
  if (node.kind === 'negative' || node.type === 'negative') return 'negative'
  if (mode === 'student' && node.type === 'trap') return 'trap'
  const hex = galaxyColors?.[node.galaxy || '默认星系'] || galaxyColorOf(node.galaxy)
  return `g:${hex}`
}

/** 星星纹理：径向渐变光核 + 十字星芒 */
const starTexCache = new Map()
function getStarTexture(key) {
  const cached = starTexCache.get(key)
  if (cached) return cached
  const colors = key.startsWith('g:')
    ? specFromHex(key.slice(2))
    : STAR_COLORS[key] || STAR_COLORS.knowledge
  const size = 256
  const c = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  // 径向渐变：白核 → 主色 → 透明
  const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.62)
  g.addColorStop(0, colors.core)
  g.addColorStop(0.3, colors.mid)
  g.addColorStop(0.75, colors.outer)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)

  // 十字星芒：四条主芒 + 四条短斜芒
  ctx.globalCompositeOperation = 'lighter'
  const rgb = colors.spike
  const spike = (angle, len, width, alpha) => {
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate(angle)
    const sg = ctx.createLinearGradient(0, 0, len, 0)
    sg.addColorStop(0, `rgba(${rgb},${alpha})`)
    sg.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = sg
    ctx.beginPath()
    ctx.moveTo(0, -width)
    ctx.quadraticCurveTo(len * 0.42, -width * 0.16, len, 0)
    ctx.quadraticCurveTo(len * 0.42, width * 0.16, 0, width)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2, c * 0.98, size * 0.035, 0.85)
  for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2 + Math.PI / 4, c * 0.55, size * 0.02, 0.5)

  const tex = new THREE.CanvasTexture(canvas)
  starTexCache.set(key, tex)
  return tex
}

let ringTex = null
function getRingTexture() {
  if (ringTex) return ringTex
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = 5
  ctx.shadowColor = 'rgba(255,255,255,0.9)'
  ctx.shadowBlur = 10
  ctx.beginPath()
  ctx.arc(64, 64, 50, 0, Math.PI * 2)
  ctx.stroke()
  ringTex = new THREE.CanvasTexture(canvas)
  return ringTex
}

/**
 * 星系名称标签纹理：纯色文字（无发光），字号/颜色可调
 * @param {string} text 星系名
 * @param {number} fontSize 字号 12~40
 * @param {string} color 文字颜色（hex）
 */
function makeLabelTexture(text, fontSize = 22, color = '#e2e8f0') {
  const scale = 2 // 超采样，保证放大后边缘清晰
  const font = `600 ${fontSize * scale}px "Microsoft YaHei", "PingFang SC", sans-serif`
  const measure = document.createElement('canvas').getContext('2d')
  measure.font = font
  const w = Math.ceil(measure.measureText(text).width) + 48
  const h = fontSize * scale + 28
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.font = font
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color // 纯色，不再使用发光阴影
  ctx.fillText(text, 24, h / 2 + 2)
  return { tex: new THREE.CanvasTexture(canvas), aspect: w / h }
}

/* ---------- 节点视觉 ---------- */

/** 节点基础半径（不含选中/闪烁等临时缩放） */
function baseRadiusOf(node) {
  const s = typeof node.strength === 'number' ? node.strength : 0.8
  if (node.type === 'paper') return 4.4 + s * 1.6 // 文献星：星系中心大星
  if (node.kind === 'negative' || node.type === 'negative') return 3.6 // 阴性星
  if (node.type === 'trap') return 3.4 // 坑星
  return 1.8 + s * 3.2 // 知识星 / 要素星
}

function applyNodeVisual(node) {
  if (!node.__star) return
  const isTrap = node.type === 'trap'
  const isNegative = node.kind === 'negative' || node.type === 'negative'
  const s = node.strength
  const flashing = node.__flashUntil && performance.now() < node.__flashUntil

  let radius = baseRadiusOf(node)
  if (node.__selected) radius *= 1.35 // 选中放大
  if (node.__linkSource) radius *= 1.25
  const pulse = flashing ? Math.abs(Math.sin(performance.now() / 170)) : 0
  if (flashing) radius *= 1 + 0.4 * pulse // 闪烁脉冲

  // 亮度按 strength 映射：记忆越强星越亮；trap / 阴性星保持暗红低亮
  const brightness = isTrap || isNegative ? 0.45 + 0.4 * s : 0.3 + 0.7 * s
  node.__star.material.opacity = Math.min(1, brightness + 0.35 * pulse)
  node.__star.scale.setScalar(radius * 3.2)

  // 光环：连线源(琥珀) > 选中(青) > hover(白)
  const ring = node.__ring
  let ringColor = null
  if (node.__linkSource) ringColor = '#fbbf24'
  else if (node.__selected) ringColor = '#7dd3fc'
  else if (node.__hover) ringColor = '#e2e8f0'
  if (ringColor) {
    ring.visible = true
    ring.material.color.set(ringColor)
    ring.scale.setScalar(radius * 4.4)
  } else {
    ring.visible = false
  }
}

/* ---------- 卫星陨石环带 ---------- */

const MAX_SATELLITES = 8 // 每颗主星最多的卫星数（节点多时减少绘制数量）

/** 节点越多，每圈卫星越少，避免性能与视觉负担 */
function satelliteCountFor(nodeCount) {
  if (nodeCount <= 10) return 8
  if (nodeCount <= 20) return 6
  if (nodeCount <= 35) return 4
  if (nodeCount <= 55) return 3
  return 2
}

/** 主星：学生模式所有星；科研模式仅文献星（要素星绕文献星，不再套环带） */
function isMainStar(node, mode) {
  return mode === 'student' ? true : node.kind === 'paper'
}

/** 字符串确定性哈希：环带倾角/相位/速度按 id 固定，重建不跳变 */
function hashId(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** 科研模式节点类型标签（tooltip 用） */
const RESEARCH_KIND_LABEL = {
  paper: '文献',
  question: '研究问题',
  method: '方法',
  conclusion: '结论',
  negative: '阴性结果',
}

const ForceGalaxy = forwardRef(function ForceGalaxy(
  {
    cards,
    links,
    nowMs,
    galaxies,
    galaxyColors = {},
    selectedId,
    linkSource,
    selectedLinkId = null,
    onNodeClick,
    onLinkClick,
    mode = 'student',
    labelFontSize = 22,
    labelColor = '#e2e8f0',
    showSatellites = true,
  },
  ref,
) {
  const fgRef = useRef()
  const wrapRef = useRef(null)
  const nodeCache = useRef(new Map())
  const graphRef = useRef({ nodes: [], links: [] })
  const labelsRef = useRef(new Map()) // galaxy 名 -> 标签 sprite
  const anchorsRef = useRef({})
  const dustRef = useRef(null)
  const hoverRef = useRef(null)
  const flashingRef = useRef(new Set())
  const showSatRef = useRef(showSatellites)
  showSatRef.current = showSatellites

  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  })

  useEffect(() => {
    const onResize = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // 节点对象引用稳定：时间流逝只更新 strength，不重建、不重热力导向
  const graphData = useMemo(() => {
    const seen = new Set()
    const nodes = cards.map((c) => {
      seen.add(c.id)
      let node = nodeCache.current.get(c.id)
      if (!node) {
        node = { id: c.id }
        nodeCache.current.set(c.id, node)
      }
      node.name = c.title
      node.summary = c.content
      node.source = c.source ?? ''
      // 学生模式：knowledge / trap；科研模式：paper / question / method / conclusion
      node.type = c.type || 'knowledge'
      node.kind = c.kind || node.type
      node.galaxy = c.galaxy || '默认星系'
      node.strength = retention(c, nowMs)
      node.card = c
      return node
    })
    for (const id of [...nodeCache.current.keys()]) {
      if (!seen.has(id)) nodeCache.current.delete(id)
    }
    return { nodes, links: links.map((l) => ({ ...l })) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, links])
  graphRef.current = graphData

  /* ---------- 节点三维对象 ---------- */
  const nodeThreeObject = useCallback((node) => {
    const group = new THREE.Group()

    // 发光星星：径向渐变 + 十字星芒纹理贴到 Sprite（颜色由 类型/galaxy 决定）
    const star = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getStarTexture(nodeTexKey(node, mode, galaxyColors)),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    const ring = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getRingTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      }),
    )
    ring.visible = false

    group.add(star)
    group.add(ring)

    // 卫星陨石环带：虚线椭圆轨道 + 沿轨道慢转的暗色小点（比主星暗、不发光）
    if (isMainStar(node, mode)) {
      const baseR = baseRadiusOf(node)
      const a = baseR * 2.3 + 3.5
      const b = a * 0.62
      const h = hashId(String(node.id))

      const beltGroup = new THREE.Group()

      const pts = new THREE.EllipseCurve(0, 0, a, b).getPoints(72)
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts)
      const orbit = new THREE.Line(
        orbitGeo,
        new THREE.LineDashedMaterial({
          color: 0x6b7280,
          transparent: true,
          opacity: 0.32,
          dashSize: 1.6,
          gapSize: 1.1,
          depthWrite: false,
        }),
      )
      orbit.computeLineDistances()

      const satGeo = new THREE.BufferGeometry()
      satGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(MAX_SATELLITES * 3), 3),
      )
      const sats = new THREE.Points(
        satGeo,
        new THREE.PointsMaterial({
          color: 0x98a0b3,
          size: 1.0,
          transparent: true,
          opacity: 0.7,
          sizeAttenuation: true,
          depthWrite: false,
        }),
      )
      sats.frustumCulled = false

      beltGroup.add(orbit)
      beltGroup.add(sats)
      // 轨道面近似水平 + 少量随机倾角（按 id 确定性取值）
      beltGroup.rotation.x = Math.PI / 2 + ((h % 11) - 5) * 0.045
      beltGroup.rotation.z = ((h % 7) - 3) * 0.05
      group.add(beltGroup)

      node.__belt = {
        a,
        b,
        group: beltGroup,
        sats,
        phase: ((h % 100) / 100) * Math.PI * 2,
        speed: 0.1 + (h % 5) * 0.02, // 慢速公转
      }
    } else {
      node.__belt = null
    }

    node.__star = star
    node.__ring = ring
    applyNodeVisual(node)
    return group
  }, [mode, galaxyColors])

  /* ---------- 时间/状态变化时更新节点视觉 ---------- */
  useEffect(() => {
    graphData.nodes.forEach((node) => {
      node.strength = retention(node.card, nowMs)
      applyNodeVisual(node)
    })
  }, [nowMs, graphData])

  useEffect(() => {
    graphData.nodes.forEach((node) => {
      node.__selected = node.id === selectedId
      node.__linkSource = node.id === linkSource
      applyNodeVisual(node)
    })
  }, [selectedId, linkSource, graphData])

  /* ---------- 环带显示/隐藏开关 ---------- */
  useEffect(() => {
    for (const node of graphData.nodes) {
      if (node.__belt) node.__belt.group.visible = showSatellites
    }
  }, [showSatellites, graphData])

  /* ---------- 力参数：初始间距拉大，星星散开不挤压（保持可拖拽/旋转/缩放） ---------- */
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    fg.d3Force('charge')?.strength(-300)
    fg.d3Force('link')?.distance(100)
    fg.d3ReheatSimulation()
  }, [])

  /* ---------- 星系锚点力：同星系节点聚在一起 ---------- */
  useEffect(() => {
    const fg = fgRef.current
    if (!fg || galaxies.length === 0) return
    const anchors = {}
    const R = galaxies.length > 1 ? 200 : 0
    galaxies.forEach((name, i) => {
      const angle = (i / galaxies.length) * Math.PI * 2
      anchors[name] = {
        x: Math.cos(angle) * R,
        y: i % 2 === 0 ? 18 : -18,
        z: Math.sin(angle) * R,
      }
    })
    anchorsRef.current = anchors

    fg.d3Force('galaxy', (alpha) => {
      for (const n of graphRef.current.nodes) {
        const a = anchors[n.galaxy] || anchors['默认星系']
        if (!a) continue
        n.vx += (a.x - n.x) * alpha * 0.08
        n.vy += (a.y - n.y) * alpha * 0.08
        n.vz += (a.z - n.z) * alpha * 0.08
      }
    })
    fg.d3ReheatSimulation()
    return () => fg.d3Force('galaxy', null)
  }, [galaxies])

  /* ---------- 星系名称标签（空间悬浮，纯色 / 字号 / 颜色可调） ---------- */
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    const scene = fg.scene()
    for (const [, sprite] of labelsRef.current) {
      scene.remove(sprite)
      sprite.material.map.dispose()
      sprite.material.dispose()
    }
    labelsRef.current.clear()
    // 标签随字号缩放：40 -> 24（原尺寸），12 -> 12.8
    const sh = 8 + labelFontSize * 0.4
    for (const name of galaxies) {
      const { tex, aspect } = makeLabelTexture(name, labelFontSize, labelColor)
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
      )
      sprite.scale.set(sh * aspect, sh, 1)
      sprite.renderOrder = 2
      scene.add(sprite)
      labelsRef.current.set(name, sprite)
    }
  }, [galaxies, labelFontSize, labelColor])

  /* ---------- 背景：星云渐变 + 远景星点 + 星尘粒子 ---------- */
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    const scene = fg.scene()
    const objs = []

    // 星云
    const nebulas = [
      { inner: 'rgba(76,96,220,0.6)', pos: [-280, 90, -420], scale: 950 },
      { inner: 'rgba(150,60,220,0.5)', pos: [330, -130, -380], scale: 800 },
      { inner: 'rgba(40,180,200,0.45)', pos: [70, 220, -540], scale: 700 },
    ]
    for (const nb of nebulas) {
      const mat = new THREE.SpriteMaterial({
        map: makeRadialTexture(nb.inner, 'rgba(0,0,0,0)'),
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const sp = new THREE.Sprite(mat)
      sp.position.set(nb.pos[0], nb.pos[1], nb.pos[2])
      sp.scale.setScalar(nb.scale)
      scene.add(sp)
      objs.push(sp)
    }

    // 远景星点
    const starCount = 900
    const starPos = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const r = 500 + Math.random() * 700
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
      starPos[i * 3 + 2] = r * Math.cos(phi)
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0x9aa3d8,
        size: 1.6,
        transparent: true,
        opacity: 0.75,
        sizeAttenuation: true,
      }),
    )
    scene.add(stars)
    objs.push(stars)

    // 近景星尘（缓慢旋转）
    const dustCount = 260
    const dustPos = new Float32Array(dustCount * 3)
    for (let i = 0; i < dustCount; i++) {
      const r = 180 + Math.random() * 300
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      dustPos[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      dustPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta)
      dustPos[i * 3 + 2] = r * Math.cos(phi)
    }
    const dustGeo = new THREE.BufferGeometry()
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xa5b4fc,
        size: 2.6,
        transparent: true,
        opacity: 0.3,
        sizeAttenuation: true,
      }),
    )
    scene.add(dust)
    objs.push(dust)
    dustRef.current = dust

    fg.cameraPosition({ x: 0, y: 50, z: 430 })

    return () => {
      for (const o of objs) {
        scene.remove(o)
        if (o.geometry) o.geometry.dispose()
        if (o.material) {
          if (o.material.map) o.material.map.dispose()
          o.material.dispose()
        }
      }
      dustRef.current = null
    }
  }, [])

  /* ---------- 动画循环：星尘旋转 / 标签跟随质心 / 卫星公转 / 闪烁脉冲 ---------- */
  useEffect(() => {
    let raf
    const tick = () => {
      if (dustRef.current) dustRef.current.rotation.y += 0.0004

      const nodes = graphRef.current.nodes
      if (nodes.length > 0 && labelsRef.current.size > 0) {
        const sums = {}
        for (const n of nodes) {
          if (n.x === undefined) continue
          const g = n.galaxy || '默认星系'
          const acc = sums[g] || (sums[g] = { x: 0, y: 0, z: 0, c: 0 })
          acc.x += n.x
          acc.y += n.y
          acc.z += n.z
          acc.c += 1
        }
        for (const [name, sprite] of labelsRef.current) {
          const acc = sums[name]
          if (!acc) {
            sprite.visible = false
            continue
          }
          sprite.visible = true
          sprite.position.set(acc.x / acc.c, acc.y / acc.c + 22, acc.z / acc.c)
        }
      }

      // 卫星沿椭圆轨道慢转；节点多时自动减少每圈卫星数量
      if (showSatRef.current && nodes.length > 0) {
        const satCount = satelliteCountFor(nodes.length)
        const t = performance.now() / 1000
        for (const node of nodes) {
          const belt = node.__belt
          if (!belt || !belt.group.visible) continue
          belt.sats.geometry.setDrawRange(0, satCount)
          const pos = belt.sats.geometry.attributes.position
          for (let i = 0; i < satCount; i++) {
            const ang = belt.phase + t * belt.speed + (i * Math.PI * 2) / MAX_SATELLITES
            pos.setXYZ(i, Math.cos(ang) * belt.a, Math.sin(ang) * belt.b, 0)
          }
          pos.needsUpdate = true
        }
      }

      const now = performance.now()
      for (const id of [...flashingRef.current]) {
        const node = graphRef.current.nodes.find((n) => n.id === id)
        if (!node || !node.__flashUntil || now >= node.__flashUntil) {
          flashingRef.current.delete(id)
          if (node) {
            node.__flashUntil = 0
            applyNodeVisual(node)
          }
          continue
        }
        applyNodeVisual(node)
      }

      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  /* ---------- 对外 API：相机飞行 + 闪烁 ---------- */
  useImperativeHandle(ref, () => ({
    flyToNode(id) {
      const fg = fgRef.current
      const node = graphRef.current.nodes.find((n) => n.id === id)
      if (!fg || !node || node.x === undefined) return
      const cp = fg.cameraPosition()
      const dx = cp.x - node.x
      const dy = cp.y - node.y
      const dz = cp.z - node.z
      const len = Math.hypot(dx, dy, dz) || 1
      const dist = 85
      fg.cameraPosition(
        {
          x: node.x + (dx / len) * dist,
          y: node.y + (dy / len) * dist,
          z: node.z + (dz / len) * dist,
        },
        { x: node.x, y: node.y, z: node.z },
        1200,
      )
    },
    flyToGalaxy(name) {
      const fg = fgRef.current
      const members = graphRef.current.nodes.filter(
        (n) => (n.galaxy || '默认星系') === name && n.x !== undefined,
      )
      if (!fg || members.length === 0) return
      const cx = members.reduce((a, n) => a + n.x, 0) / members.length
      const cy = members.reduce((a, n) => a + n.y, 0) / members.length
      const cz = members.reduce((a, n) => a + n.z, 0) / members.length
      const cp = fg.cameraPosition()
      const dx = cp.x - cx
      const dy = cp.y - cy
      const dz = cp.z - cz
      const len = Math.hypot(dx, dy, dz) || 1
      const dist = 190
      fg.cameraPosition(
        { x: cx + (dx / len) * dist, y: cy + (dy / len) * dist, z: cz + (dz / len) * dist },
        { x: cx, y: cy, z: cz },
        1400,
      )
    },
    flash(id) {
      const node = graphRef.current.nodes.find((n) => n.id === id)
      if (!node) return
      node.__flashUntil = performance.now() + 2400
      flashingRef.current.add(id)
    },
  }))

  /* ---------- hover 光环 ---------- */
  const handleHover = useCallback((node) => {
    const prev = hoverRef.current
    if (prev && prev !== node) {
      prev.__hover = false
      applyNodeVisual(prev)
    }
    hoverRef.current = node || null
    if (node) {
      node.__hover = true
      applyNodeVisual(node)
    }
    // 悬停星星时鼠标变 pointer，离开恢复
    if (wrapRef.current) wrapRef.current.style.cursor = node ? 'pointer' : ''
  }, [])

  const nodeLabel = useCallback(
    (node) => {
      const info =
        mode === 'research'
          ? RESEARCH_KIND_LABEL[node.kind] || '要素'
          : `强度 ${(node.strength * 100).toFixed(0)}%`
      return `<div style="background:rgba(5,5,16,0.88);border:1px solid rgba(255,255,255,0.15);border-radius:8px;padding:4px 10px;font-size:12px;color:#e2e8f0;white-space:nowrap">${node.name} · ${node.galaxy || '默认星系'} · ${info}</div>`
    },
    [mode],
  )

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <ForceGraph3D
        ref={fgRef}
        width={size.width}
        height={size.height}
        graphData={graphData}
        backgroundColor="#050510"
        showNavInfo={false}
        nodeLabel={nodeLabel}
        nodeThreeObject={nodeThreeObject}
        onNodeHover={handleHover}
        onNodeClick={onNodeClick}
        // 连线：每条线按自身 width 渲染（0.4~3，默认 0.8）；
        // WebGL 下线宽可能被忽略，用透明度辅助区分粗细：越粗越不透明
        linkWidth={(l) => l.width || 0.8}
        linkColor={(l) => {
          const w = Math.min(3, l.weight || 1)
          const lw = l.width || 0.8
          const scale = Math.min(1.9, Math.max(0.6, 0.35 + lw * 0.75))
          const a = Math.min(0.9, (0.22 + w * 0.04) * scale)
          const sel = l.id === selectedLinkId // 选中线高亮
          if (typeof l.id === 'string') {
            if (l.id.startsWith('m:')) return sel ? 'rgba(251,191,36,0.95)' : `rgba(251,191,36,${a})` // 手动关联线
            if (l.id.startsWith('c:')) return sel ? 'rgba(192,132,252,0.95)' : `rgba(192,132,252,${Math.min(0.62, a + 0.14)})` // 引文线
          }
          return sel ? 'rgba(186,230,253,0.95)' : `rgba(147,197,253,${a})`
        }}
        linkDirectionalArrowLength={4}
        linkDirectionalArrowRelPos={0.94}
        linkDirectionalParticles={(l) => ((l.weight || 1) >= 2 ? 2 : 1)}
        linkDirectionalParticleWidth={(l) => Math.min(4, 0.8 + (l.width || 0.8) * 0.9)}
        linkDirectionalParticleSpeed={0.004}
        linkDirectionalParticleColor={(l) => {
          if (typeof l.id === 'string') {
            if (l.id.startsWith('m:')) return 'rgba(251,191,36,0.55)'
            if (l.id.startsWith('c:')) return 'rgba(192,132,252,0.6)'
          }
          return 'rgba(125,211,252,0.5)'
        }}
        linkLabel={(l) => {
          const name =
            typeof l.id === 'string' && l.id.startsWith('c:') ? '引文连线 · ' : ''
          return `<div style="background:rgba(5,5,16,0.88);border:1px solid rgba(255,255,255,0.15);border-radius:6px;padding:2px 8px;font-size:11px;color:#7dd3fc">${name}点击选中此连线 · 可调粗细 / 删除</div>`
        }}
        onLinkClick={onLinkClick}
        // 拖拽节点：库内部拖动时已实时更新 fx/fy/fz 为绝对位置，
        // 不要在 onNodeDrag 里覆盖（translate 只是位移增量）；松手固定在释放处
        enableNodeDrag={true}
        onNodeDragEnd={(node) => {
          node.fx = node.x
          node.fy = node.y
          node.fz = node.z
        }}
        cooldownTicks={160}
        d3AlphaDecay={0.028}
        d3VelocityDecay={0.3}
      />
    </div>
  )
})

export default ForceGalaxy
