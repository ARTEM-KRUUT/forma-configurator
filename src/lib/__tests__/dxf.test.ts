import { describe, expect, it } from 'vitest'
import sample1Dxf from '../../../public/samples/sample-1room.dxf?raw'
import sample2Dxf from '../../../public/samples/sample-2room.dxf?raw'
import { apartmentList, options } from '../../config'
import type { Selection, WallDef } from '../../config/types'
import { exportDxf } from '../dxfExport'
import { importDxf } from '../dxfImport'
import { getBounds, polygonArea } from '../geometry'

function totalWallLength(walls: WallDef[]): number {
  return walls.reduce((sum, w) => sum + Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]), 0)
}

function countOpenings(walls: WallDef[], type: 'door' | 'window'): number {
  return walls.reduce((sum, w) => sum + (w.openings ?? []).filter((op) => op.type === type).length, 0)
}

function makeDefaultSelection(layoutId: string): Selection {
  return {
    layout: layoutId,
    floor: options.packages[0].floor,
    walls: options.packages[0].walls,
    doors: options.packages[0].doors,
    kitchenLayout: options.groups.kitchenLayout.options[0].id,
    kitchenFronts: options.groups.kitchenFronts.options[0].id,
  }
}

describe('DXF round-trip (exportDxf -> importDxf)', () => {
  it.each(apartmentList)('сохраняет габариты, стены, проёмы и комнаты для $id', (apt) => {
    const layout = apt.layouts[0]
    const selection = makeDefaultSelection(layout.id)
    const dxf = exportDxf(apt, layout, selection)
    expect(dxf).toContain('SECTION')
    expect(dxf).toContain('EOF')

    const imported = importDxf(dxf, { id: `${apt.id}-roundtrip`, title: apt.title, wallHeight: apt.wallHeight })
    const origBounds = getBounds(apt)
    const impBounds = getBounds(imported.apartment)

    expect(Math.abs(impBounds.w - origBounds.w)).toBeLessThanOrEqual(0.05)
    expect(Math.abs(impBounds.d - origBounds.d)).toBeLessThanOrEqual(0.05)

    const impLayout = imported.apartment.layouts[0]
    expect(impLayout).toBeDefined()

    // Наружные и внутренние стены
    expect(imported.stats.shellWalls).toBeGreaterThanOrEqual(apt.shell.walls.length)
    expect(imported.stats.interiorWalls).toBeGreaterThan(0)
    expect(Math.abs(totalWallLength(imported.apartment.shell.walls) - totalWallLength(apt.shell.walls))).toBeLessThanOrEqual(0.5)
    expect(Math.abs(totalWallLength(impLayout.walls) - totalWallLength(layout.walls))).toBeLessThanOrEqual(1.0)

    // Окна и двери
    const origAllWalls = [...apt.shell.walls, ...layout.walls]
    const origWindows = countOpenings(origAllWalls, 'window')
    const origDoors = countOpenings(origAllWalls, 'door')
    expect(imported.stats.windows).toBe(origWindows)
    expect(imported.stats.doors).toBeGreaterThanOrEqual(origDoors)

    // Комнаты и общая площадь
    expect(impLayout.rooms.length).toBeGreaterThanOrEqual(layout.rooms.length)
    const impArea = impLayout.rooms.reduce((sum, r) => sum + Math.abs(polygonArea(r.polygon)), 0)
    expect(Math.abs(impArea - apt.area)).toBeLessThanOrEqual(0.5)
  })
})

describe('DXF импорт демо-файлов из public/samples', () => {
  it('корректно импортирует sample-1room.dxf', () => {
    const result = importDxf(sample1Dxf)
    const layout = result.apartment.layouts[0]
    const allOpenings = [...result.apartment.shell.walls, ...layout.walls].flatMap((w) => w.openings ?? [])

    expect(result.stats.scaleToMeters).toBe(0.001)
    expect(layout.rooms.length).toBe(4)
    expect(result.apartment.area).toBeCloseTo(42, 0)
    expect(allOpenings.some((op) => op.type === 'door' && op.entrance)).toBe(true)
    expect(allOpenings.some((op) => op.type === 'door' && !op.entrance)).toBe(true)
    expect(allOpenings.some((op) => op.type === 'window')).toBe(true)
    expect(layout.kitchen.linear?.runs.length).toBeGreaterThan(0)
    expect(layout.kitchen.corner?.runs.length).toBeGreaterThan(0)
  })

  it('корректно импортирует sample-2room.dxf', () => {
    const result = importDxf(sample2Dxf)
    const layout = result.apartment.layouts[0]
    const allOpenings = [...result.apartment.shell.walls, ...layout.walls].flatMap((w) => w.openings ?? [])

    expect(result.stats.scaleToMeters).toBe(0.001)
    expect(layout.rooms.length).toBe(5)
    expect(result.apartment.area).toBeCloseTo(64.8, 0)
    expect(allOpenings.some((op) => op.type === 'door' && op.entrance)).toBe(true)
    expect(allOpenings.some((op) => op.type === 'door' && !op.entrance)).toBe(true)
    expect(allOpenings.some((op) => op.type === 'window')).toBe(true)
    expect(layout.kitchen.linear?.runs.length).toBeGreaterThan(0)
    expect(layout.kitchen.corner?.runs.length).toBeGreaterThan(0)
  })
})
