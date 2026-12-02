import { create } from 'zustand'
import { getApartment, getLayout } from '../config'
import type { FocusKey, Vec2 } from '../config/types'
import {
  clampToRoom,
  furnitureRect,
  getBounds,
  kitchenRunRect,
  pointInPolygon,
  roomAt,
  type Rect,
} from '../lib/geometry'
import {
  applyLimits,
  getAzimuth,
  goInside,
  goOverview,
  goPlan,
  hasControls,
  type CameraMode,
  type CameraPose,
} from '../scene/cameraApi'
import { useConfigStore } from './configStore'
import { log } from './logStore'

const DEG = Math.PI / 180
/** ближе к стене камера не подходит */
const WALL_MARGIN = 0.4

interface CameraState {
  mode: CameraMode
  /** комната, в которой стоит пользователь в режиме «Внутри» */
  roomId: string | null
  pose: CameraPose | null
  /** короткое сообщение поверх сцены, например об автоматической смене режима */
  notice: string | null
  init: () => void
  refit: () => void
  setMode: (mode: CameraMode, source: string) => void
  goToRoom: (roomId: string, source: string) => void
  moveTo: (point: Vec2, source: string) => void
  resetView: () => void
  resetForApartment: () => void
  focus: (key: FocusKey) => void
  setPose: (pose: CameraPose) => void
}

function context() {
  const { apartmentId, selection } = useConfigStore.getState()
  const apartment = getApartment(apartmentId)
  const layout = getLayout(apartment, selection.layout)
  return { apartment, layout, selection, bounds: getBounds(apartment) }
}

function obstacles(): Rect[] {
  const { layout, selection } = context()
  const runs = layout.kitchen[selection.kitchenLayout]?.runs ?? []
  return [...layout.furniture.map(furnitureRect), ...runs.map(kitchenRunRect)]
}

let noticeTimer: number | undefined

export const useCameraStore = create<CameraState>((set, get) => {
  const notify = (text: string) => {
    set({ notice: text })
    window.clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => set({ notice: null }), 4000)
  }

  /** Сменить режим и встать в его вид по умолчанию. */
  const enter = (mode: CameraMode, animate: boolean, roomId?: string) => {
    const { layout, bounds } = context()
    applyLimits(mode, bounds)
    if (mode === 'plan') {
      set({ mode, roomId: null })
      goPlan(bounds, animate)
    } else if (mode === 'overview') {
      set({ mode, roomId: null })
      goOverview(bounds, animate)
    } else {
      const room =
        layout.rooms.find((r) => r.id === roomId) ??
        layout.rooms.find((r) => r.id === get().roomId) ??
        layout.rooms[0]
      set({ mode, roomId: room.id })
      goInside(room.viewpoint, animate, [room.lookAt[0], EYE_LOOK, room.lookAt[1]])
    }
  }

  const switchAuto = (mode: CameraMode, text: string) => {
    log('camera_mode', { from: get().mode, to: mode, source: 'auto' })
    enter(mode, true)
    notify(text)
  }

  return {
    mode: 'overview',
    roomId: null,
    pose: null,
    notice: null,

    init: () => enter(get().mode, false),

    // после изменения размеров окна пересчитываем пределы зума
    refit: () => {
      if (hasControls()) applyLimits(get().mode, context().bounds)
    },

    setMode: (mode, source) => {
      const from = get().mode
      if (from === mode) return
      log('camera_mode', { from, to: mode, source })
      enter(mode, true)
    },

    goToRoom: (roomId, source) => {
      const { layout } = context()
      const room = layout.rooms.find((r) => r.id === roomId)
      if (!room) return
      const from = get().mode
      if (from !== 'inside') log('camera_mode', { from, to: 'inside', source })
      log('room_change', { from: get().roomId, to: roomId, source })
      enter('inside', true, roomId)
    },

    moveTo: (point, source) => {
      if (get().mode !== 'inside') return
      const { layout } = context()
      const room = roomAt(layout, point)
      if (!room) return
      const obs = obstacles()
      const crossRoom = room.id !== get().roomId
      const safe =
        clampToRoom(room.polygon, point, WALL_MARGIN, obs) ??
        clampToRoom(room.polygon, point, 0.26, obs) ??
        (crossRoom ? room.viewpoint : null)
      if (!safe) return
      log('room_move', { room: room.id, source, crossRoom })
      set({ roomId: room.id })
      let lookAt: [number, number, number] | undefined
      if (crossRoom) {
        if (safe === room.viewpoint) {
          lookAt = [room.lookAt[0], EYE_LOOK, room.lookAt[1]]
        } else {
          const pose = get().pose
          if (pose && (pose.dx !== 0 || pose.dz !== 0)) {
            const ahead: Vec2 = [safe[0] + pose.dx * 0.75, safe[1] + pose.dz * 0.75]
            if (!pointInPolygon(ahead, room.polygon)) {
              lookAt = [room.lookAt[0], EYE_LOOK, room.lookAt[1]]
            }
          }
        }
      }
      goInside(safe, true, lookAt)
    },

    resetView: () => {
      log('reset_view', { room: get().roomId })
      enter(get().mode, true)
    },

    resetForApartment: () => {
      window.clearTimeout(noticeTimer)
      set({ mode: 'overview', roomId: null, pose: null, notice: null })
      if (hasControls()) enter('overview', false)
    },

    focus: (key) => {
      if (!hasControls()) return
      const { layout, bounds } = context()
      let mode = get().mode

      // Сверху не видно ни стен, ни дверей, ни фасадов — показываем их в «Обзоре».
      const hiddenInPlan = key !== 'layout' && key !== 'floor' && key !== 'kitchen'
      if (mode === 'plan' && hiddenInPlan) {
        switchAuto('overview', 'Переключили на «Обзор», чтобы показать изменения')
        mode = 'overview'
        // для стен и пакета отделки достаточно вида по умолчанию
        if (key === 'walls' || key === 'finish') return
      }
      // Изнутри не видно, как изменились стены всей квартиры.
      if (mode === 'inside' && key === 'layout') {
        switchAuto('overview', 'Переключили на «Обзор»: планировку лучше видно сверху')
        return
      }

      const point = layout.focus[key === 'kitchenFronts' ? 'kitchen' : key]

      if (mode === 'plan') {
        if (key === 'kitchen' && point) goPlan(bounds, true, point.target, 9)
        return
      }

      if (mode === 'overview') {
        if (key === 'floor') {
          goOverview(bounds, true, { azimuth: getAzimuth(), polar: 26 * DEG })
        } else if (key === 'walls') {
          goOverview(bounds, true, { azimuth: getAzimuth(), polar: 62 * DEG })
        } else if (point) {
          goOverview(bounds, true, {
            target: point.target,
            azimuth: Math.atan2(point.from[0] - point.target[0], point.from[1] - point.target[1]),
            polar: 44 * DEG,
            distance: point.distance ?? 9,
          })
        }
        return
      }

      // режим «Внутри»
      if (key === 'floor' || key === 'walls') {
        const pose = get().pose
        if (!pose) return
        const dx = pose.dx || 0
        const dz = pose.dz || -1
        const drop = key === 'floor' ? -0.65 : 0
        goInside([pose.x, pose.z], true, [pose.x + dx, EYE_LOOK + 0.5 + drop, pose.z + dz])
      } else if (point) {
        const room = roomAt(layout, point.from)
        if (room && room.id !== get().roomId) {
          log('room_change', { from: get().roomId, to: room.id, source: 'auto' })
          set({ roomId: room.id })
        }
        goInside(point.from, true, [point.target[0], 1.1, point.target[1]])
      }
    },

    setPose: (pose) => {
      if (get().mode === 'inside') {
        const room = roomAt(context().layout, [pose.x, pose.z])
        if (room && room.id !== get().roomId) {
          set({ pose, roomId: room.id })
          return
        }
      }
      set({ pose })
    },
  }
})

/** высота точки, на которую смотрит камера из комнаты по умолчанию */
const EYE_LOOK = 1.1
