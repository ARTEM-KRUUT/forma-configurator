import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { ApartmentDef, LayoutDef, Vec2 } from '../config/types'
import { buildWall, getBounds, roomAt, type BuiltWall, type PieceKind, type WallPiece } from '../lib/geometry'
import { useCameraStore } from '../store/cameraStore'

/** До этой высоты срезаются стены, которые загораживают обзор. */
const CUT_HEIGHT = 0.15
const unitBox = new THREE.BoxGeometry(1, 1, 1)
const capMaterial = new THREE.MeshStandardMaterial({ color: '#4a4d51', roughness: 1 })
const frameMaterial = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.8 })
const sillMaterial = new THREE.MeshStandardMaterial({ color: '#f0efe9', roughness: 0.7 })
const handleMaterial = new THREE.MeshStandardMaterial({ color: '#6f7479', roughness: 0.35, metalness: 0.45 })
const entranceMaterial = new THREE.MeshStandardMaterial({ color: '#5a5d62', roughness: 0.7 })
const glassMaterial = new THREE.MeshStandardMaterial({
  color: '#c3dbe8',
  transparent: true,
  opacity: 0.35,
  roughness: 0.2,
  depthWrite: false,
})

interface Materials {
  wall: THREE.Material[]
  leaf: THREE.Material
}

function materialFor(kind: PieceKind, m: Materials): THREE.Material | THREE.Material[] {
  if (kind === 'wall') return m.wall
  if (kind === 'leaf') return m.leaf
  if (kind === 'entrance') return entranceMaterial
  if (kind === 'glass') return glassMaterial
  if (kind === 'sill') return sillMaterial
  if (kind === 'handle') return handleMaterial
  return frameMaterial
}

const DOOR_OPEN_ANGLE = 1.42 // ~81.4°

interface DoorMeta {
  swingSign: 1 | -1
  roomPlusId: string | null
  roomMinusId: string | null
  doorMid: Vec2
  doorNormal: Vec2
}

function getDoorMeta(piece: WallPiece, layout: LayoutDef): DoorMeta | null {
  if (!piece.doorMid || !piece.doorNormal) return null
  const [mx, mz] = piece.doorMid
  const [nx, nz] = piece.doorNormal
  const roomPlus = roomAt(layout, [mx + nx * 0.35, mz + nz * 0.35])
  const roomMinus = roomAt(layout, [mx - nx * 0.35, mz - nz * 0.35])
  let swingSign: 1 | -1 = 1
  if (roomPlus?.id === 'hall' && roomMinus) swingSign = -1
  else if (roomMinus?.id === 'hall' && roomPlus) swingSign = 1
  return {
    swingSign,
    roomPlusId: roomPlus?.id ?? null,
    roomMinusId: roomMinus?.id ?? null,
    doorMid: piece.doorMid,
    doorNormal: piece.doorNormal,
  }
}

function Wall({
  wall,
  layout,
  height,
  materials,
}: {
  wall: BuiltWall
  layout: LayoutDef
  height: number
  materials: Materials
}) {
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  // 0 — стена в полный рост, 1 — срезана; open: 0 — закрыта, 1 — распахнута в режиме «Внутри».
  const cut = useRef({ wall: 1, plan: 0, open: 0 })
  const doorMeta = useMemo(() => wall.pieces.map((p) => getDoorMeta(p, layout)), [wall.pieces, layout])

  useFrame((state, dt) => {
    const mode = useCameraStore.getState().mode
    let wallTarget = 0
    if (mode === 'plan') {
      wallTarget = 1
    } else if (mode === 'overview') {
      if (wall.exterior) {
        // наружная стена мешает, когда камера находится с её внешней стороны
        const cam = state.camera.position
        const side = (cam.x - wall.mid[0]) * wall.normal[0] + (cam.z - wall.mid[1]) * wall.normal[1]
        wallTarget = side > 0.3 ? 1 : 0
      } else {
        wallTarget = 1
      }
    }
    const k = Math.min(1, dt * 7)
    const c = cut.current
    c.wall += (wallTarget - c.wall) * k
    c.plan += ((mode === 'plan' ? 1 : 0) - c.plan) * k
    c.open += ((mode === 'inside' ? 1 : 0) - c.open) * k

    const wallLimit = THREE.MathUtils.lerp(height, CUT_HEIGHT, c.wall)
    // дверные полотна в «Обзоре» остаются: по ним видно выбранный цвет дверей
    const leafLimit = THREE.MathUtils.lerp(height, 0, c.plan)

    wall.pieces.forEach((piece, i) => {
      const mesh = meshes.current[i]
      if (!mesh) return
      const isLeaf = piece.kind === 'leaf' || piece.kind === 'entrance' || piece.kind === 'handle'
      const top = Math.min(piece.y1, isLeaf ? leafLimit : wallLimit)
      const h = top - piece.y0
      if (h < 0.01) {
        mesh.visible = false
        return
      }
      mesh.visible = true
      mesh.scale.set(piece.w, h, piece.depth)

      const meta = doorMeta[i]
      if (piece.hingeX !== undefined && meta) {
        const dx0 = piece.x - piece.hingeX
        const ry = -Math.sign(dx0 || 1) * meta.swingSign * (c.open * DOOR_OPEN_ANGLE)
        mesh.position.set(piece.hingeX + dx0 * Math.cos(ry), piece.y0 + h / 2, -dx0 * Math.sin(ry))
        mesh.rotation.y = ry
      } else {
        mesh.position.set(piece.x, piece.y0 + h / 2, 0)
        mesh.rotation.y = 0
      }
    })
  })

  const handleDoorClick = (meta: DoorMeta) => (e: ThreeEvent<MouseEvent>) => {
    const { mode, roomId, goToRoom } = useCameraStore.getState()
    if (mode !== 'inside') return
    e.stopPropagation()
    if (e.delta > 6) return
    let targetRoomId: string | null = null
    if (roomId && roomId === meta.roomPlusId && meta.roomMinusId) {
      targetRoomId = meta.roomMinusId
    } else if (roomId && roomId === meta.roomMinusId && meta.roomPlusId) {
      targetRoomId = meta.roomPlusId
    } else {
      const side =
        (e.camera.position.x - meta.doorMid[0]) * meta.doorNormal[0] +
        (e.camera.position.z - meta.doorMid[1]) * meta.doorNormal[1]
      targetRoomId = side >= 0 ? meta.roomMinusId : meta.roomPlusId
    }
    if (targetRoomId) goToRoom(targetRoomId, 'door')
  }

  return (
    <group
      position={[wall.origin[0], 0, wall.origin[1]]}
      rotation={[0, wall.angle, 0]}
      // стены перехватывают клики, чтобы нельзя было «кликнуть сквозь стену» по полу
      onClick={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
    >
      {wall.pieces.map((piece, i) => {
        const meta = doorMeta[i]
        const clickable = Boolean(meta && (meta.roomPlusId || meta.roomMinusId))
        return (
          <mesh
            key={i}
            ref={(m) => {
              meshes.current[i] = m
            }}
            geometry={unitBox}
            material={materialFor(piece.kind, materials)}
            castShadow={piece.kind !== 'glass'}
            receiveShadow={piece.kind !== 'glass'}
            renderOrder={piece.kind === 'glass' ? 2 : 0}
            onClick={clickable ? handleDoorClick(meta!) : undefined}
            onPointerOver={
              clickable
                ? (e) => {
                    if (useCameraStore.getState().mode !== 'inside') return
                    e.stopPropagation()
                    document.body.style.cursor = 'pointer'
                  }
                : undefined
            }
            onPointerOut={
              clickable
                ? () => {
                    document.body.style.cursor = ''
                  }
                : undefined
            }
          />
        )
      })}
    </group>
  )
}

interface WallsProps {
  apartment: ApartmentDef
  layout: LayoutDef
  wallColor: string
  doorColor: string
}

export function Walls({ apartment, layout, wallColor, doorColor }: WallsProps) {
  const walls = useMemo(() => {
    const b = getBounds(apartment)
    const center: [number, number] = [b.cx, b.cz]
    return [
      ...apartment.shell.walls.map((w) => buildWall(w, apartment.wallHeight, true, center)),
      ...layout.walls.map((w) => buildWall(w, apartment.wallHeight, false, center)),
    ]
  }, [apartment, layout])

  const materials = useMemo<Materials>(() => {
    const side = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.95 })
    // порядок граней бокса: +x, -x, +y, -y, +z, -z — верхний торец тёмный, как на чертеже
    return {
      wall: [side, side, capMaterial, side, side, side],
      leaf: new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.6 }),
    }
  }, [wallColor, doorColor])

  return (
    <group>
      {walls.map((wall) => (
        <Wall
          key={`${apartment.id}:${layout.id}:${wall.id}`}
          wall={wall}
          layout={layout}
          height={apartment.wallHeight}
          materials={materials}
        />
      ))}
    </group>
  )
}
