import * as THREE from 'three'

/** Сторона квадрата в метрах, который покрывает одна текстура. */
export const TEXTURE_METERS = 2.4

export interface PbrMaps {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

export interface WallPbrMaps {
  bumpMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
}

const pbrCache = new Map<string, PbrMaps>()
let wallPbrCache: WallPbrMaps | null = null

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shade(color: string, amount: number): string {
  const c = new THREE.Color(color)
  c.offsetHSL(0, 0, amount)
  return `#${c.getHexString()}`
}

function rgba(hex: string, alpha: number): string {
  const c = new THREE.Color(hex)
  const r = Math.round(c.r * 255)
  const g = Math.round(c.g * 255)
  const b = Math.round(c.b * 255)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return [canvas, canvas.getContext('2d')!]
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeat: number,
  srgb: boolean,
  anisotropy = 16,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat, repeat)
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = anisotropy
  return texture
}

function drawPlankSegment(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  rowH: number,
  color: string,
  tone: number,
  roughVal: number,
  rand: () => number,
) {
  const plankColor = shade(color, tone)
  colorCtx.fillStyle = plankColor
  colorCtx.fillRect(x, y, len, rowH)

  bumpCtx.fillStyle = 'rgb(214, 214, 214)'
  bumpCtx.fillRect(x, y, len, rowH)

  roughCtx.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`
  roughCtx.fillRect(x, y, len, rowH)

  // Продольные волокна древесины
  const darkFiber = shade(plankColor, -0.14)
  const lightFiber = shade(plankColor, 0.09)
  const fiberCount = 58
  for (let f = 0; f < fiberCount; f++) {
    const fy = y + 3 + rand() * (rowH - 6)
    const lw = 0.8 + rand() * 1.9
    const wave = (rand() - 0.5) * 4.5
    const dark = rand() > 0.35

    colorCtx.strokeStyle = rgba(dark ? darkFiber : lightFiber, 0.045 + rand() * 0.085)
    colorCtx.lineWidth = lw
    colorCtx.beginPath()
    colorCtx.moveTo(x, fy)
    colorCtx.bezierCurveTo(
      x + len * 0.33,
      fy + wave,
      x + len * 0.66,
      fy - wave,
      x + len,
      fy + (rand() - 0.5) * 2,
    )
    colorCtx.stroke()

    const bGray = dark ? 196 : 226
    bumpCtx.strokeStyle = `rgba(${bGray}, ${bGray}, ${bGray}, 0.25)`
    bumpCtx.lineWidth = lw
    bumpCtx.beginPath()
    bumpCtx.moveTo(x, fy)
    bumpCtx.lineTo(x + len, fy)
    bumpCtx.stroke()

    const rGray = dark ? Math.min(220, roughVal + 24) : Math.max(95, roughVal - 18)
    roughCtx.strokeStyle = `rgba(${rGray}, ${rGray}, ${rGray}, 0.28)`
    roughCtx.lineWidth = lw
    roughCtx.beginPath()
    roughCtx.moveTo(x, fy)
    roughCtx.lineTo(x + len, fy)
    roughCtx.stroke()
  }

  // Редкие сучки на части досок
  if (rand() < 0.32) {
    const kx = x + len * (0.2 + rand() * 0.6)
    const ky = y + rowH * (0.25 + rand() * 0.5)
    const rx = 12 + rand() * 14
    const ry = 3.5 + rand() * 3.5

    for (let ring = 2; ring >= 0; ring--) {
      const s = 1 + ring * 0.45
      colorCtx.fillStyle = rgba(shade(plankColor, -0.22 + ring * 0.05), 0.16 - ring * 0.04)
      colorCtx.beginPath()
      colorCtx.ellipse(kx, ky, rx * s, ry * s, (rand() - 0.5) * 0.12, 0, Math.PI * 2)
      colorCtx.fill()
    }
    bumpCtx.fillStyle = 'rgba(165, 165, 165, 0.35)'
    bumpCtx.beginPath()
    bumpCtx.ellipse(kx, ky, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2)
    bumpCtx.fill()

    roughCtx.fillStyle = 'rgba(185, 185, 185, 0.35)'
    roughCtx.beginPath()
    roughCtx.ellipse(kx, ky, rx, ry, 0, 0, Math.PI * 2)
    roughCtx.fill()
  }

  // Вертикальная торцевая микро-фаска стыка
  const bevelW = 3
  colorCtx.fillStyle = shade(color, -0.18)
  colorCtx.fillRect(x + len - bevelW, y, bevelW, rowH)

  bumpCtx.fillStyle = 'rgb(52, 52, 52)'
  bumpCtx.fillRect(x + len - bevelW, y, bevelW, rowH)

  roughCtx.fillStyle = 'rgb(240, 240, 240)'
  roughCtx.fillRect(x + len - bevelW, y, bevelW, rowH)
}

function drawPlanksPbr(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  size: number,
  color: string,
) {
  const rand = mulberry32(7)
  const rows = 12
  const rowH = size / rows

  colorCtx.fillStyle = color
  colorCtx.fillRect(0, 0, size, size)
  bumpCtx.fillStyle = 'rgb(214, 214, 214)'
  bumpCtx.fillRect(0, 0, size, size)
  roughCtx.fillStyle = 'rgb(138, 138, 138)'
  roughCtx.fillRect(0, 0, size, size)

  for (let r = 0; r < rows; r++) {
    const y = r * rowH
    // Бесшовная раскладка: 2 доски в ряду с перевязкой швов и переносом через границу size
    const offset = ((r * 0.37 + rand() * 0.16) % 1) * size
    const firstLen = size * (0.42 + rand() * 0.16)
    const planks: [number, number][] = [
      [offset, firstLen],
      [offset + firstLen, size - firstLen],
    ]

    for (const [px, len] of planks) {
      const tone = (rand() - 0.5) * 0.08
      const roughVal = Math.round(132 + (rand() - 0.5) * 22)
      const subSeed = Math.floor(rand() * 1_000_000)

      const wrappedX = ((px % size) + size) % size
      drawPlankSegment(
        colorCtx,
        bumpCtx,
        roughCtx,
        wrappedX,
        y,
        len,
        rowH,
        color,
        tone,
        roughVal,
        mulberry32(subSeed),
      )
      if (wrappedX + len > size) {
        drawPlankSegment(
          colorCtx,
          bumpCtx,
          roughCtx,
          wrappedX - size,
          y,
          len,
          rowH,
          color,
          tone,
          roughVal,
          mulberry32(subSeed),
        )
      }
    }

    // Продольная микро-фаска между рядами досок
    const seamH = 3
    colorCtx.fillStyle = shade(color, -0.16)
    colorCtx.fillRect(0, y, size, seamH)
    colorCtx.fillStyle = rgba(shade(color, 0.08), 0.18)
    colorCtx.fillRect(0, y + seamH, size, 1.5)

    bumpCtx.fillStyle = 'rgb(52, 52, 52)'
    bumpCtx.fillRect(0, y, size, seamH)

    roughCtx.fillStyle = 'rgb(240, 240, 240)'
    roughCtx.fillRect(0, y, size, seamH)
  }
}

function drawTilesPbr(
  colorCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  size: number,
  color: string,
) {
  const rand = mulberry32(11)
  const n = 4 // плитка 60×60 см
  const tile = size / n
  const grout = 6

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x0 = i * tile
      const y0 = j * tile
      const tileColor = shade(color, (rand() - 0.5) * 0.045)
      const roughBase = Math.round(154 + (rand() - 0.5) * 18)

      colorCtx.fillStyle = tileColor
      colorCtx.fillRect(x0, y0, tile, tile)

      bumpCtx.fillStyle = 'rgb(220, 220, 220)'
      bumpCtx.fillRect(x0, y0, tile, tile)

      roughCtx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`
      roughCtx.fillRect(x0, y0, tile, tile)

      // Мягкие минеральные прожилки внутри керамогранита
      const veinLight = shade(tileColor, 0.07)
      const veinDark = shade(tileColor, -0.08)
      for (let v = 0; v < 4; v++) {
        const vx0 = x0 + rand() * tile
        const vy0 = y0 + rand() * tile
        const vx1 = x0 + rand() * tile
        const vy1 = y0 + rand() * tile
        const light = rand() > 0.5
        colorCtx.strokeStyle = rgba(light ? veinLight : veinDark, 0.05 + rand() * 0.05)
        colorCtx.lineWidth = 3 + rand() * 7
        colorCtx.beginPath()
        colorCtx.moveTo(vx0, vy0)
        colorCtx.quadraticCurveTo(x0 + rand() * tile, y0 + rand() * tile, vx1, vy1)
        colorCtx.stroke()

        const rVein = light ? roughBase - 14 : roughBase + 14
        roughCtx.strokeStyle = `rgba(${rVein}, ${rVein}, ${rVein}, 0.25)`
        roughCtx.lineWidth = 4 + rand() * 6
        roughCtx.beginPath()
        roughCtx.moveTo(vx0, vy0)
        roughCtx.quadraticCurveTo(x0 + rand() * tile, y0 + rand() * tile, vx1, vy1)
        roughCtx.stroke()
      }

      // Минеральная каменная зернистость
      const darkGrain = shade(tileColor, -0.14)
      const lightGrain = shade(tileColor, 0.1)
      for (let s = 0; s < 1400; s++) {
        const gx = x0 + rand() * tile
        const gy = y0 + rand() * tile
        const gs = 1 + rand() * 2.2
        const dark = rand() > 0.45
        colorCtx.fillStyle = rgba(dark ? darkGrain : lightGrain, 0.035 + rand() * 0.055)
        colorCtx.fillRect(gx, gy, gs, gs)

        if (s % 2 === 0) {
          const b = dark ? 204 : 230
          bumpCtx.fillStyle = `rgba(${b}, ${b}, ${b}, 0.3)`
          bumpCtx.fillRect(gx, gy, gs, gs)
        }
        if (s % 3 === 0) {
          const r = dark ? roughBase + 20 : roughBase - 14
          roughCtx.fillStyle = `rgba(${r}, ${r}, ${r}, 0.25)`
          roughCtx.fillRect(gx, gy, gs, gs)
        }
      }

      // Лёгкая светлая кромка у края плитки
      colorCtx.strokeStyle = rgba(shade(tileColor, 0.08), 0.18)
      colorCtx.lineWidth = 2
      colorCtx.strokeRect(x0 + grout * 0.5 + 1, y0 + grout * 0.5 + 1, tile - grout - 2, tile - grout - 2)
    }
  }

  // Затирка швов: углублённая в bumpMap и матовая в roughnessMap
  colorCtx.fillStyle = shade(color, -0.12)
  bumpCtx.fillStyle = 'rgb(44, 44, 44)'
  roughCtx.fillStyle = 'rgb(242, 242, 242)'

  for (let i = 0; i <= n; i++) {
    const pos = i * tile - grout / 2
    colorCtx.fillRect(pos, 0, grout, size)
    colorCtx.fillRect(0, pos, size, grout)

    bumpCtx.fillRect(pos, 0, grout, size)
    bumpCtx.fillRect(0, pos, size, grout)

    roughCtx.fillRect(pos, 0, grout, size)
    roughCtx.fillRect(0, pos, size, grout)
  }
}

/** Кешированный PBR-набор текстур пола: альбедо, рельеф швов/волокон и карта шероховатости. */
export function getFloorPbrMaps(kind: 'planks' | 'tiles', color: string): PbrMaps {
  const key = `${kind}:${color}`
  const cached = pbrCache.get(key)
  if (cached) return cached

  const size = 1024
  const [colorCanvas, colorCtx] = makeCanvas(size)
  const [bumpCanvas, bumpCtx] = makeCanvas(size)
  const [roughCanvas, roughCtx] = makeCanvas(size)

  if (kind === 'planks') {
    drawPlanksPbr(colorCtx, bumpCtx, roughCtx, size, color)
  } else {
    drawTilesPbr(colorCtx, bumpCtx, roughCtx, size, color)
  }

  const repeat = 1 / TEXTURE_METERS
  const maps: PbrMaps = {
    map: configureTexture(colorCanvas, repeat, true, 16),
    bumpMap: configureTexture(bumpCanvas, repeat, false, 16),
    roughnessMap: configureTexture(roughCanvas, repeat, false, 16),
  }
  pbrCache.set(key, maps)
  return maps
}

/** Процедурная текстура пола. Рисуется один раз на canvas и кешируется. */
export function getFloorTexture(kind: 'planks' | 'tiles', color: string): THREE.CanvasTexture {
  return getFloorPbrMaps(kind, color).map
}

function fillWrappedCircle(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  radius: number,
  style: string,
) {
  ctx.fillStyle = style
  const offsetsX = [0]
  const offsetsY = [0]
  if (x - radius < 0) offsetsX.push(size)
  if (x + radius > size) offsetsX.push(-size)
  if (y - radius < 0) offsetsY.push(size)
  if (y + radius > size) offsetsY.push(-size)

  for (const ox of offsetsX) {
    for (const oy of offsetsY) {
      ctx.beginPath()
      ctx.arc(x + ox, y + oy, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/** Тонкая микрофактура окрашенной штукатурки для стен (512×512). */
export function getWallPbrMaps(): WallPbrMaps {
  if (wallPbrCache) return wallPbrCache

  const size = 512
  const rand = mulberry32(29)
  const [bumpCanvas, bumpCtx] = makeCanvas(size)
  const [roughCanvas, roughCtx] = makeCanvas(size)

  bumpCtx.fillStyle = 'rgb(128, 128, 128)'
  bumpCtx.fillRect(0, 0, size, size)

  roughCtx.fillStyle = 'rgb(220, 220, 220)'
  roughCtx.fillRect(0, 0, size, size)

  // Мягкие полупрозрачные перепады штукатурки
  for (let i = 0; i < 320; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 8 + rand() * 16
    const b = rand() > 0.5 ? 142 : 114
    fillWrappedCircle(bumpCtx, size, x, y, r, `rgba(${b}, ${b}, ${b}, 0.05)`)

    const rg = rand() > 0.5 ? 232 : 206
    fillWrappedCircle(roughCtx, size, x, y, r, `rgba(${rg}, ${rg}, ${rg}, 0.06)`)
  }

  // Мелкое зерно валика и краски
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size
    const y = rand() * size
    const r = 0.8 + rand() * 1.4
    const b = rand() > 0.5 ? 156 : 100
    fillWrappedCircle(bumpCtx, size, x, y, r, `rgba(${b}, ${b}, ${b}, 0.14)`)

    if (i % 2 === 0) {
      const rg = rand() > 0.5 ? 236 : 204
      fillWrappedCircle(roughCtx, size, x, y, r, `rgba(${rg}, ${rg}, ${rg}, 0.14)`)
    }
  }

  wallPbrCache = {
    bumpMap: configureTexture(bumpCanvas, 3, false, 8),
    roughnessMap: configureTexture(roughCanvas, 3, false, 8),
  }
  return wallPbrCache
}
