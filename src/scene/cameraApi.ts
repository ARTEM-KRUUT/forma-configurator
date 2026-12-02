import * as THREE from 'three'
import { CameraControlsImpl } from '@react-three/drei'
import type { Vec2 } from '../config/types'
import type { Bounds } from '../lib/geometry'

/**
 * Тонкая обёртка над camera-controls: лимиты для трёх режимов и перелёты.
 * Ничего не знает про сторы — ими пользуется cameraStore.
 */

export type CameraMode = 'plan' | 'overview' | 'inside'
export type GestureKind = 'rotate' | 'zoom' | 'pan'

export const EYE_HEIGHT = 1.6
export const FOV = 40
/** угол обзора в режиме «Внутри» */
export const FOV_INSIDE = 72
const DEG = Math.PI / 180
const ACTION = CameraControlsImpl.ACTION
/** в режиме «Внутри» камера вращается вокруг точки в сантиметре перед собой */
const LOOK_RADIUS = 0.01
/** два пальца: щипок — зум, сдвиг — движение вдоль пола (в типах библиотеки значение пропущено) */
const TWO_FINGERS = ACTION.TOUCH_DOLLY_SCREEN_PAN as unknown as typeof ACTION.TOUCH_DOLLY_TRUCK

let controls: CameraControlsImpl | null = null
let aspect = 1.5
let currentMode: CameraMode = 'overview'
let onGesture: (kind: GestureKind) => void = () => {}

const reducedMotion =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()

export function setGestureHandler(handler: (kind: GestureKind) => void) {
  onGesture = handler
}

export function setAspect(value: number) {
  aspect = value
}

export function hasControls() {
  return controls !== null
}

export function attachControls(c: CameraControlsImpl | null): () => void {
  controls = c
  if (!c) return () => {}

  c.smoothTime = 0.32
  c.draggingSmoothTime = 0.09
  c.dollyToCursor = false
  c.restThreshold = 0.005

  // Жест считаем один раз: от нажатия до отпускания, по тому, что реально изменилось.
  let start: { az: number; polar: number; dist: number; target: THREE.Vector3 } | null = null
  const handleStart = () => {
    start = {
      az: c.azimuthAngle,
      polar: c.polarAngle,
      dist: c.distance,
      target: c.getTarget(new THREE.Vector3(), false),
    }
  }
  const handleEnd = () => {
    if (!start) return
    const target = c.getTarget(v1, false)
    const rotated =
      Math.abs(c.azimuthAngle - start.az) > 0.03 || Math.abs(c.polarAngle - start.polar) > 0.03
    const zoomed = Math.abs(c.distance - start.dist) / Math.max(start.dist, 0.001) > 0.04
    const panned = target.distanceTo(start.target) > 0.15
    if (rotated) onGesture('rotate')
    if (zoomed && currentMode !== 'inside') onGesture('zoom')
    if (panned && currentMode !== 'inside') onGesture('pan')
    start = null
  }
  c.addEventListener('controlstart', handleStart)
  c.addEventListener('controlend', handleEnd)

  // Колесо мыши: серию прокруток подряд считаем одним зумом.
  const dom = (c as unknown as { _domElement?: HTMLElement })._domElement
  let wheelTimer: number | undefined
  const handleWheel = () => {
    if (currentMode === 'inside') return
    if (wheelTimer === undefined) onGesture('zoom')
    window.clearTimeout(wheelTimer)
    wheelTimer = window.setTimeout(() => {
      wheelTimer = undefined
    }, 400)
  }
  dom?.addEventListener('wheel', handleWheel, { passive: true })

  return () => {
    c.removeEventListener('controlstart', handleStart)
    c.removeEventListener('controlend', handleEnd)
    dom?.removeEventListener('wheel', handleWheel)
    controls = null
  }
}

function fitDistance(b: Bounds, margin: number): number {
  const t = Math.tan((FOV / 2) * DEG)
  return Math.max((b.d / 2 + margin) / t, (b.w / 2 + margin) / (t * aspect))
}

/** Ограничения камеры для режима. Вызывается перед перелётом. */
export function applyLimits(mode: CameraMode, b: Bounds) {
  const c = controls
  if (!c) return
  currentMode = mode
  c.normalizeRotations()
  const fit = fitDistance(b, 0.8)

  if (mode === 'plan') {
    c.minPolarAngle = 0
    c.maxPolarAngle = 0
    c.minAzimuthAngle = 0
    c.maxAzimuthAngle = 0
    c.minDistance = 4
    c.maxDistance = fit * 1.4
    c.azimuthRotateSpeed = 1
    c.polarRotateSpeed = 1
    c.mouseButtons.left = ACTION.SCREEN_PAN
    c.mouseButtons.right = ACTION.SCREEN_PAN
    c.mouseButtons.middle = ACTION.DOLLY
    c.mouseButtons.wheel = ACTION.DOLLY
    c.touches.one = ACTION.TOUCH_SCREEN_PAN
    c.touches.two = TWO_FINGERS
    c.touches.three = TWO_FINGERS
    c.setBoundary(
      new THREE.Box3(new THREE.Vector3(b.minX, 0, b.minZ), new THREE.Vector3(b.maxX, 0, b.maxZ)),
    )
  } else if (mode === 'overview') {
    // не ниже 15° над горизонтом: под пол уйти нельзя
    c.minPolarAngle = 8 * DEG
    c.maxPolarAngle = 75 * DEG
    c.minAzimuthAngle = -Infinity
    c.maxAzimuthAngle = Infinity
    c.minDistance = 5
    c.maxDistance = fit * 1.6
    c.azimuthRotateSpeed = 1
    c.polarRotateSpeed = 1
    c.mouseButtons.left = ACTION.ROTATE
    c.mouseButtons.right = ACTION.SCREEN_PAN
    c.mouseButtons.middle = ACTION.DOLLY
    c.mouseButtons.wheel = ACTION.DOLLY
    c.touches.one = ACTION.TOUCH_ROTATE
    c.touches.two = TWO_FINGERS
    c.touches.three = TWO_FINGERS
    c.setBoundary(
      new THREE.Box3(new THREE.Vector3(b.minX, 0, b.minZ), new THREE.Vector3(b.maxX, 0, b.maxZ)),
    )
  } else {
    c.minPolarAngle = 55 * DEG
    c.maxPolarAngle = 125 * DEG
    c.minAzimuthAngle = -Infinity
    c.maxAzimuthAngle = Infinity
    c.minDistance = LOOK_RADIUS
    c.maxDistance = LOOK_RADIUS
    // отрицательная скорость: сцена «тянется» за пальцем, как в панорамах
    c.azimuthRotateSpeed = -0.35
    c.polarRotateSpeed = -0.35
    c.mouseButtons.left = ACTION.ROTATE
    c.mouseButtons.right = ACTION.NONE
    c.mouseButtons.middle = ACTION.NONE
    c.mouseButtons.wheel = ACTION.NONE
    c.touches.one = ACTION.TOUCH_ROTATE
    c.touches.two = ACTION.NONE
    c.touches.three = ACTION.NONE
    c.setBoundary(
      new THREE.Box3(
        new THREE.Vector3(b.minX + 0.2, EYE_HEIGHT - 0.05, b.minZ + 0.2),
        new THREE.Vector3(b.maxX - 0.2, EYE_HEIGHT + 0.05, b.maxZ - 0.2),
      ),
    )
  }
}

function fly(position: THREE.Vector3, target: THREE.Vector3, animate: boolean) {
  if (!controls) return
  controls.normalizeRotations()
  void controls.setLookAt(
    position.x,
    position.y,
    position.z,
    target.x,
    target.y,
    target.z,
    animate && !reducedMotion,
  )
}

/** Вид сверху. Без аргументов — вся квартира целиком. */
export function goPlan(b: Bounds, animate: boolean, focus?: Vec2, distance?: number) {
  const x = focus ? focus[0] : b.cx
  const z = focus ? focus[1] : b.cz
  const dist = distance ?? fitDistance(b, 1.5)
  fly(v1.set(x, dist, z), v2.set(x, 0, z), animate)
}

export interface OverviewPose {
  target?: Vec2
  /** радианы; 0 — камера с юга (со стороны входа) */
  azimuth?: number
  /** радианы от вертикали */
  polar?: number
  distance?: number
}

export const OVERVIEW_DEFAULT = { azimuth: 32 * DEG, polar: 50 * DEG }

export function goOverview(b: Bounds, animate: boolean, pose: OverviewPose = {}) {
  const tx = pose.target ? pose.target[0] : b.cx
  const tz = pose.target ? pose.target[1] : b.cz
  const az = pose.azimuth ?? OVERVIEW_DEFAULT.azimuth
  const polar = pose.polar ?? OVERVIEW_DEFAULT.polar
  const r = pose.distance ?? fitDistance(b, 0.8) * 1.4
  v1.set(
    tx + r * Math.sin(polar) * Math.sin(az),
    r * Math.cos(polar),
    tz + r * Math.sin(polar) * Math.cos(az),
  )
  fly(v1, v2.set(tx, 0, tz), animate)
}

/**
 * Вид из точки на уровне глаз.
 * lookAt — куда смотреть; если не задан, направление взгляда сохраняется.
 */
export function goInside(from: Vec2, animate: boolean, lookAt?: [number, number, number]) {
  if (!controls) return
  const dir = new THREE.Vector3()
  if (lookAt) {
    dir.set(lookAt[0] - from[0], lookAt[1] - EYE_HEIGHT, lookAt[2] - from[1])
  } else {
    controls.camera.getWorldDirection(dir)
  }
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1)
  dir.normalize()
  v1.set(from[0], EYE_HEIGHT, from[1])
  v2.copy(v1).addScaledVector(dir, LOOK_RADIUS)
  fly(v1, v2, animate)
}

export function getAzimuth(): number {
  return controls ? controls.azimuthAngle : OVERVIEW_DEFAULT.azimuth
}

export function getOverviewTarget(): Vec2 | undefined {
  if (!controls) return undefined
  const t = controls.getTarget(v1, true)
  return [t.x, t.z]
}

export interface CameraPose {
  /** положение камеры на плане */
  x: number
  z: number
  /** горизонтальное направление взгляда, нормированное; (0,0) — смотрит строго вниз */
  dx: number
  dz: number
  /** точка, на которую смотрит камера */
  tx: number
  tz: number
}

const dirTmp = new THREE.Vector3()
const targetTmp = new THREE.Vector3()

export function readPose(): CameraPose | null {
  if (!controls) return null
  const cam = controls.camera
  cam.getWorldDirection(dirTmp)
  const len = Math.hypot(dirTmp.x, dirTmp.z)
  controls.getTarget(targetTmp, false)
  return {
    x: cam.position.x,
    z: cam.position.z,
    dx: len > 0.05 ? dirTmp.x / len : 0,
    dz: len > 0.05 ? dirTmp.z / len : 0,
    tx: targetTmp.x,
    tz: targetTmp.z,
  }
}

/** Состояние камеры для отладки и автотестов. */
export function getCameraDebug() {
  if (!controls) return null
  const p = controls.camera.position
  const t = controls.getTarget(new THREE.Vector3(), false)
  const r = (n: number) => Math.round(n * 100) / 100
  return {
    position: [r(p.x), r(p.y), r(p.z)],
    target: [r(t.x), r(t.y), r(t.z)],
    distance: r(controls.distance),
    polarDeg: r(controls.polarAngle / DEG),
    azimuthDeg: r(controls.azimuthAngle / DEG),
  }
}
