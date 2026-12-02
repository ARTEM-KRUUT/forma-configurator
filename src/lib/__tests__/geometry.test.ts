import { describe, expect, it } from 'vitest'
import { apartmentList, defaultApartmentId, getApartment } from '../../config'
import {
  buildWall,
  clampToRoom,
  furnitureRect,
  getBounds,
  kitchenRunRect,
  pointInPolygon,
  polygonArea,
  roomAt,
} from '../geometry'

const defaultApartment = getApartment(defaultApartmentId)

describe.each(apartmentList)('геометрия квартиры $id', (apartment) => {
  it('комнаты каждой планировки покрывают всю площадь без наложений', () => {
    const b = getBounds(apartment)
    for (const layout of apartment.layouts) {
      const area = layout.rooms.reduce((sum, r) => sum + Math.abs(polygonArea(r.polygon)), 0)
      expect(area).toBeCloseTo(b.w * b.d, 5)
      expect(area).toBeCloseTo(apartment.area, 1)
    }
  })

  it('точки обзора и фокуса стоят внутри комнат, не в мебели и не вплотную к стене', () => {
    for (const layout of apartment.layouts) {
      const obstacles = [
        ...layout.furniture.map(furnitureRect),
        ...Object.values(layout.kitchen).flatMap((k) => k.runs.map(kitchenRunRect)),
      ]
      const points = [...layout.rooms.map((r) => r.viewpoint), ...Object.values(layout.focus).map((f) => f.from)]
      for (const p of points) {
        const room = roomAt(layout, p)
        expect(room, `${apartment.id}/${layout.id}: точка ${p} вне комнат`).not.toBeNull()
        const safe = clampToRoom(room!.polygon, p, 0.4, obstacles)
        expect(safe, `${apartment.id}/${layout.id}: точка ${p} в мебели`).not.toBeNull()
        expect(Math.hypot(safe![0] - p[0], safe![1] - p[1])).toBeLessThan(0.01)
      }
    }
  })

  it('нормаль наружной стены смотрит от центра квартиры', () => {
    const b = getBounds(apartment)
    for (const def of apartment.shell.walls) {
      const wall = buildWall(def, apartment.wallHeight, true, [b.cx, b.cz])
      const dot = wall.normal[0] * (wall.mid[0] - b.cx) + wall.normal[1] * (wall.mid[1] - b.cz)
      expect(dot).toBeGreaterThan(0)
    }
  })

  it('каждый внутренний проём и дверь соединяют две разные комнаты', () => {
    const b = getBounds(apartment)
    for (const layout of apartment.layouts) {
      for (const wallDef of layout.walls) {
        const dx = wallDef.to[0] - wallDef.from[0]
        const dz = wallDef.to[1] - wallDef.from[1]
        const len = Math.hypot(dx, dz)
        const built = buildWall(wallDef, apartment.wallHeight, false, [b.cx, b.cz])
        for (const op of wallDef.openings ?? []) {
          if (op.type === 'window' || (op.type === 'door' && op.entrance)) continue
          const midOffset = op.offset + op.width / 2
          const mx = wallDef.from[0] + (dx / len) * midOffset
          const mz = wallDef.from[1] + (dz / len) * midOffset
          const roomPlus = roomAt(layout, [mx + built.normal[0] * 0.35, mz + built.normal[1] * 0.35])
          const roomMinus = roomAt(layout, [mx - built.normal[0] * 0.35, mz - built.normal[1] * 0.35])
          expect(roomPlus, `${apartment.id}/${layout.id}/${wallDef.id}`).not.toBeNull()
          expect(roomMinus, `${apartment.id}/${layout.id}/${wallDef.id}`).not.toBeNull()
          expect(roomPlus!.id).not.toBe(roomMinus!.id)
        }
      }
    }
  })

  it('из прихожей через проёмы и двери можно попасть во все комнаты планировки без столкновения полотна с мебелью', () => {
    const b = getBounds(apartment)
    for (const layout of apartment.layouts) {
      const graph = new Map<string, Set<string>>()
      for (const room of layout.rooms) graph.set(room.id, new Set())

      const obstacles = [
        ...layout.furniture.map(furnitureRect),
        ...Object.values(layout.kitchen).flatMap((k) => k.runs.map(kitchenRunRect)),
      ]

      for (const wallDef of layout.walls) {
        const dx = wallDef.to[0] - wallDef.from[0]
        const dz = wallDef.to[1] - wallDef.from[1]
        const len = Math.hypot(dx, dz)
        const built = buildWall(wallDef, apartment.wallHeight, false, [b.cx, b.cz])

        for (const op of wallDef.openings ?? []) {
          if (op.type === 'window' || (op.type === 'door' && op.entrance)) continue
          const midOffset = op.offset + op.width / 2
          const mx = wallDef.from[0] + (dx / len) * midOffset
          const mz = wallDef.from[1] + (dz / len) * midOffset
          const roomPlus = roomAt(layout, [mx + built.normal[0] * 0.35, mz + built.normal[1] * 0.35])
          const roomMinus = roomAt(layout, [mx - built.normal[0] * 0.35, mz - built.normal[1] * 0.35])
          if (roomPlus && roomMinus) {
            graph.get(roomPlus.id)!.add(roomMinus.id)
            graph.get(roomMinus.id)!.add(roomPlus.id)
          }
        }

        for (const piece of built.pieces) {
          if (piece.kind !== 'leaf' || piece.hingeX === undefined || !piece.doorMid || !piece.doorNormal) continue
          const [dmx, dmz] = piece.doorMid
          const [dnx, dnz] = piece.doorNormal
          const roomPlus = roomAt(layout, [dmx + dnx * 0.35, dmz + dnz * 0.35])
          const roomMinus = roomAt(layout, [dmx - dnx * 0.35, dmz - dnz * 0.35])
          let swingSign = 1
          if (roomPlus?.id === 'hall' && roomMinus) swingSign = -1
          else if (roomMinus?.id === 'hall' && roomPlus) swingSign = 1

          const dx0 = piece.x - piece.hingeX
          const dxEnd = dx0 * 2
          const ry = -Math.sign(dx0 || 1) * swingSign * 1.42
          const localX = piece.hingeX + dxEnd * Math.cos(ry)
          const localZ = -dxEnd * Math.sin(ry)
          const tipX = built.origin[0] + localX * Math.cos(built.angle) + localZ * Math.sin(built.angle)
          const tipZ = built.origin[1] - localX * Math.sin(built.angle) + localZ * Math.cos(built.angle)

          for (const obs of obstacles) {
            const hitsObs = tipX > obs.minX && tipX < obs.maxX && tipZ > obs.minZ && tipZ < obs.maxZ
            expect(hitsObs, `${apartment.id}/${layout.id}/${wallDef.id}: дверь задевает мебель в [${tipX.toFixed(2)}, ${tipZ.toFixed(2)}]`).toBe(false)
          }
        }
      }

      const startId = layout.rooms.some((r) => r.id === 'hall') ? 'hall' : layout.rooms[0].id
      const visited = new Set<string>([startId])
      const queue = [startId]
      while (queue.length > 0) {
        const cur = queue.shift()!
        for (const nxt of graph.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt)
            queue.push(nxt)
          }
        }
      }
      expect(visited.size, `${apartment.id}/${layout.id}: не все комнаты достижимы`).toBe(layout.rooms.length)
    }
  })
})

describe('buildWall', () => {
  it('стена с дверью делится на два простенка, перемычку и полотно', () => {
    const def = defaultApartment.layouts[0].walls.find((w) => w.id === 'bedroom-south')!
    const wall = buildWall(def, 2.7, false, [4.6, 3])
    expect(wall.pieces.filter((p) => p.kind === 'wall')).toHaveLength(3)
    expect(wall.pieces.filter((p) => p.kind === 'leaf')).toHaveLength(1)
  })
})

describe('clampToRoom', () => {
  const room = defaultApartment.layouts[0].rooms.find((r) => r.id === 'bedroom')!.polygon

  it('отодвигает точку от стены на заданный отступ', () => {
    const p = clampToRoom(room, [0.05, 2], 0.4)!
    expect(p[0]).toBeCloseTo(0.4, 5)
    expect(p[1]).toBeCloseTo(2, 5)
  })

  it('не трогает точку в середине комнаты', () => {
    expect(clampToRoom(room, [1.8, 1.9], 0.4)).toEqual([1.8, 1.9])
  })

  it('выталкивает точку из мебели', () => {
    const bed = { minX: 0.2, maxX: 2.2, minZ: 0.9, maxZ: 2.5 }
    const p = clampToRoom(room, [2.1, 1.7], 0.4, [bed])!
    expect(p[0]).toBeGreaterThanOrEqual(2.2)
    expect(pointInPolygon(p, room)).toBe(true)
  })
})
