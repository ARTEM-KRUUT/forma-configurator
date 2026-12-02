import * as THREE from 'three'

/** Сторона квадрата в метрах, который покрывает одна текстура. */
export const TEXTURE_METERS = 2.4

const cache = new Map<string, THREE.CanvasTexture>()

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

function drawPlanks(ctx: CanvasRenderingContext2D, size: number, color: string) {
  const rand = mulberry32(7)
  const rows = 12
  const rowH = size / rows
  const line = size / 512
  ctx.fillStyle = color
  ctx.fillRect(0, 0, size, size)
  for (let r = 0; r < rows; r++) {
    let x = -rand() * size * 0.5
    while (x < size) {
      const len = size * (0.4 + rand() * 0.25)
      ctx.fillStyle = shade(color, (rand() - 0.5) * 0.07)
      ctx.fillRect(x, r * rowH, len, rowH)
      ctx.fillStyle = shade(color, -0.12)
      ctx.fillRect(x + len - line, r * rowH, 1.5 * line, rowH)
      x += len
    }
    ctx.fillStyle = shade(color, -0.1)
    ctx.fillRect(0, r * rowH, size, 1.5 * line)
  }
}

function drawTiles(ctx: CanvasRenderingContext2D, size: number, color: string) {
  const rand = mulberry32(11)
  const n = 4 // плитка 60 см
  const tile = size / n
  const grout = 3 * (size / 512)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      ctx.fillStyle = shade(color, (rand() - 0.5) * 0.04)
      ctx.fillRect(i * tile, j * tile, tile, tile)
    }
  }
  ctx.fillStyle = shade(color, -0.1)
  for (let i = 0; i <= n; i++) {
    ctx.fillRect(i * tile - grout / 2, 0, grout, size)
    ctx.fillRect(0, i * tile - grout / 2, size, grout)
  }
}

/** Процедурная текстура пола. Рисуется один раз на canvas и кешируется. */
export function getFloorTexture(kind: 'planks' | 'tiles', color: string): THREE.CanvasTexture {
  const key = `${kind}:${color}`
  const cached = cache.get(key)
  if (cached) return cached

  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  if (kind === 'planks') drawPlanks(ctx, size, color)
  else drawTiles(ctx, size, color)

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1 / TEXTURE_METERS, 1 / TEXTURE_METERS)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 16
  cache.set(key, texture)
  return texture
}
