import { describe, expect, it } from 'vitest'
import { getApartment, getLayout, options } from '../../config'
import type { ApartmentDef, LayoutDef, Selection } from '../../config/types'
import { calcBom } from '../bom'

function makeSelection(layoutId: string, kitchenLayout = 'linear'): Selection {
  return {
    layout: layoutId,
    floor: options.packages[0].floor,
    walls: options.packages[0].walls,
    doors: options.packages[0].doors,
    kitchenLayout,
    kitchenFronts: options.groups.kitchenFronts.options[0].id,
  }
}

function polygonPerimeter(polygon: [number, number][]): number {
  let perim = 0
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    perim += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return perim
}

describe('calcBom', () => {
  const twoRoom = getApartment('two-room-55')
  const studio = getApartment('studio-30')

  it('считает сумму площадей полов и запасы (+10% полы, +5% плинтус)', () => {
    const layout = getLayout(twoRoom, 'open')
    const report = calcBom(twoRoom, layout, makeSelection(layout.id))

    expect(Math.abs(report.totalFloorArea - twoRoom.area)).toBeLessThanOrEqual(0.1)
    expect(Math.abs(report.dryFloorNet + report.wetTileNet - report.totalFloorArea)).toBeLessThanOrEqual(0.1)
    expect(report.wetTileNet).toBeGreaterThan(0)
    expect(report.dryFloorNet).toBeGreaterThan(0)

    expect(Math.abs(report.dryFloorWithReserve - report.dryFloorNet * 1.1)).toBeLessThanOrEqual(0.1)
    expect(Math.abs(report.wetTileWithReserve - report.wetTileNet * 1.1)).toBeLessThanOrEqual(0.1)
    expect(Math.abs(report.plinthWithReserve - report.plinthNet * 1.05)).toBeLessThanOrEqual(0.1)
  })

  it('вычитает проёмы из площади стен и считает краску в 2 слоя по 0.12 л/м²', () => {
    const layout = getLayout(twoRoom, 'open')
    const report = calcBom(twoRoom, layout, makeSelection(layout.id))

    expect(report.rooms.length).toBe(layout.rooms.length)
    expect(report.rooms.some((r) => r.netWallArea < r.grossWallArea)).toBe(true)
    for (const room of report.rooms) {
      expect(room.netWallArea).toBeLessThan(room.grossWallArea)
      expect(room.netWallArea).toBeGreaterThan(0)
    }

    expect(Math.abs(report.paintLitersTwoCoats - report.wallPaintAreaNet * 2 * 0.12)).toBeLessThanOrEqual(0.1)
  })

  it('вычитает ширины дверей из плинтуса сухих комнат и исключает мокрые комнаты', () => {
    const layout = getLayout(studio, 'open')
    const baseReport = calcBom(studio, layout, makeSelection(layout.id))

    const dryPerimSum = layout.rooms
      .filter((r) => !r.wet)
      .reduce((sum, r) => sum + polygonPerimeter(r.polygon), 0)
    expect(baseReport.plinthNet).toBeLessThan(dryPerimSum)

    // Если убрать флаг wet у Санузла, длина плинтуса должна вырасти на его периметр (за вычетом двери)
    const allDryLayout: LayoutDef = {
      ...layout,
      rooms: layout.rooms.map((r) => ({ ...r, wet: false })),
    }
    const allDryApt: ApartmentDef = { ...studio, layouts: [allDryLayout] }
    const allDryReport = calcBom(allDryApt, allDryLayout, makeSelection(allDryLayout.id))
    expect(allDryReport.wetTileNet).toBeCloseTo(0, 2)
    expect(allDryReport.plinthNet).toBeGreaterThan(baseReport.plinthNet + 7)

    // Если убрать дверь в Санузел (ширина 0.8 м), со стороны прихожей пропадает вычет двери
    const noBathDoorLayout: LayoutDef = {
      ...layout,
      walls: layout.walls.map((w) => (w.id === 'bath-east' ? { ...w, openings: [] } : w)),
    }
    const noBathDoorApt: ApartmentDef = { ...studio, layouts: [noBathDoorLayout] }
    const noBathDoorReport = calcBom(noBathDoorApt, noBathDoorLayout, makeSelection(noBathDoorLayout.id))
    expect(noBathDoorReport.plinthNet - baseReport.plinthNet).toBeCloseTo(0.8, 1)
  })

  it('формирует ведомость проёмов в миллиметрах и параметры кухни/столешницы/фартука', () => {
    const layout = getLayout(twoRoom, 'open')
    const linearReport = calcBom(twoRoom, layout, makeSelection(layout.id, 'linear'))
    const cornerReport = calcBom(twoRoom, layout, makeSelection(layout.id, 'corner'))

    expect(linearReport.doorsTotalCount).toBe(3)
    expect(linearReport.windowsTotalCount).toBe(4)
    expect(linearReport.openings.length).toBeGreaterThanOrEqual(3)

    const openingsJson = JSON.stringify(linearReport.openings)
    expect(openingsJson).toContain('1000')
    expect(openingsJson).toContain('800')
    expect(openingsJson).toContain('1600')
    expect(openingsJson).toContain('2100')
    expect(openingsJson).toContain('1500')

    expect(linearReport.kitchenLength).toBeCloseTo(2.59, 1)
    expect(linearReport.worktopLength).toBeGreaterThan(0)
    expect(linearReport.apronArea).toBeGreaterThan(0)

    expect(cornerReport.kitchenLength).toBeGreaterThan(linearReport.kitchenLength)
    expect(cornerReport.worktopLength).toBeGreaterThan(linearReport.worktopLength)
    expect(cornerReport.apronArea).toBeGreaterThan(linearReport.apronArea)
  })

  it('считает демонтаж и монтаж перегородок относительно базовой планировки', () => {
    const baseLayout = getLayout(twoRoom, 'open')
    const baseReport = calcBom(twoRoom, baseLayout, makeSelection(baseLayout.id))
    expect(baseReport.demolishedArea).toBe(0)
    expect(baseReport.installedArea).toBe(0)
    expect(baseReport.demolishedWalls).toHaveLength(0)
    expect(baseReport.installedWalls).toHaveLength(0)

    const isolatedLayout = getLayout(twoRoom, 'isolated')
    const isolatedReport = calcBom(twoRoom, isolatedLayout, makeSelection(isolatedLayout.id))
    expect(isolatedReport.installedArea > 0 || isolatedReport.demolishedArea > 0).toBe(true)
    expect(isolatedReport.installedArea).toBeGreaterThan(0)
    expect(isolatedReport.installedWalls.length).toBeGreaterThan(0)
  })
})
