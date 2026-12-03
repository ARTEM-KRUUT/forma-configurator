import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildApartmentFromRawCad } from '../dxfImport'
import { importDwg, parseDwgBuffer } from '../dwgImport'
import { clampToRoom, furnitureRect, getBounds, kitchenRunRect, pointInPolygon, roomAt } from '../geometry'

describe('DWG импорт (WASM @mlightcad/libredwg-web)', () => {
  it('читает реальный бинарный файл RE-Aprt-ONEbd_AB.dwg, определяет слои, комнаты, окна и двери', async () => {
    const filePath = path.resolve(process.cwd(), 'public/samples/RE-Aprt-ONEbd_AB.dwg')
    const buffer = fs.readFileSync(filePath)
    const doc = await parseDwgBuffer(buffer)

    expect(doc.detectedUnit).toBe('m')
    expect(doc.layers.some((l) => /wall/i.test(l.name))).toBe(true)

    const result = await importDwg(buffer, { title: 'RE-Aprt-ONEbd_AB', wallHeight: 2.8 })
    const apt = result.apartment
    const layout = apt.layouts[0]
    const bounds = getBounds(apt)

    // Габариты ~9.8 x 6.3 м, площадь ~60-64 м²
    expect(bounds.w).toBeGreaterThan(8.5)
    expect(bounds.w).toBeLessThan(11.0)
    expect(bounds.d).toBeGreaterThan(5.5)
    expect(bounds.d).toBeLessThan(7.5)

    // Двойные стены схлопнуты и комнаты замкнуты
    expect(layout.rooms.length).toBeGreaterThanOrEqual(4)
    expect(result.stats.doors).toBeGreaterThanOrEqual(4)
    expect(result.stats.windows).toBeGreaterThanOrEqual(3)

    // Названия комнат переведены и мокрая зона размечена
    expect(layout.rooms.some((r) => r.wet && /санузел/i.test(r.title))).toBe(true)
    expect(layout.rooms.some((r) => /спальня|гостиная|кухня/i.test(r.title))).toBe(true)

    // Точки камеры безопасны
    const obstacles = [
      ...layout.furniture.map(furnitureRect),
      ...Object.values(layout.kitchen).flatMap((k) => k.runs.map(kitchenRunRect)),
    ]
    for (const room of layout.rooms) {
      expect(pointInPolygon(room.viewpoint, room.polygon)).toBe(true)
      expect(roomAt(layout, room.viewpoint)?.id).toBe(room.id)
      expect(clampToRoom(room.polygon, room.viewpoint, 0.25, obstacles)).not.toBeNull()
    }
    expect(layout.kitchen.linear?.runs.length).toBeGreaterThan(0)
    expect(layout.kitchen.corner?.runs.length).toBeGreaterThan(0)
  })

  it('схлопывает двойные параллельные стены (250 мм наружные и 120 мм перегородка)', () => {
    // Прямоугольная коробка 6x4 м с наружными двойными стенами 0.25 м и внутренней перегородкой 0.12 м
    const segs = [
      // Внешний контур
      { layer: 'A-WALL', x1: 0, y1: 0, x2: 6000, y2: 0 },
      { layer: 'A-WALL', x1: 6000, y1: 0, x2: 6000, y2: 4000 },
      { layer: 'A-WALL', x1: 6000, y1: 4000, x2: 0, y2: 4000 },
      { layer: 'A-WALL', x1: 0, y1: 4000, x2: 0, y2: 0 },
      // Внутренний контур (отступ 250 мм)
      { layer: 'A-WALL', x1: 250, y1: 250, x2: 5750, y2: 250 },
      { layer: 'A-WALL', x1: 5750, y1: 250, x2: 5750, y2: 3750 },
      { layer: 'A-WALL', x1: 5750, y1: 3750, x2: 250, y2: 3750 },
      { layer: 'A-WALL', x1: 250, y1: 3750, x2: 250, y2: 250 },
      // Внутренняя перегородка x = 2500..2620 (120 мм), с проёмом двери y = 1000..1900
      { layer: 'A-WALL', x1: 2500, y1: 250, x2: 2500, y2: 1000 },
      { layer: 'A-WALL', x1: 2620, y1: 250, x2: 2620, y2: 1000 },
      { layer: 'A-WALL', x1: 2500, y1: 1900, x2: 2500, y2: 3750 },
      { layer: 'A-WALL', x1: 2620, y1: 1900, x2: 2620, y2: 3750 },
      { layer: 'A-DOOR', x1: 2560, y1: 1000, x2: 2560, y2: 1900 },
    ]
    const texts = [
      { layer: 'A-AREA', x: 1300, y: 2000, text: 'Прихожая' },
      { layer: 'A-AREA', x: 4200, y: 2000, text: 'Кухня-гостиная' },
    ]

    const res = buildApartmentFromRawCad(segs, [], texts, { source: 'dwg', collapseDoubleLines: true })
    expect(res.stats.scaleToMeters).toBe(0.001)
    expect(res.stats.rooms).toBe(2)
    expect(res.stats.doors).toBeGreaterThanOrEqual(1)
    expect(res.apartment.shell.walls.some((w) => w.thickness >= 0.24)).toBe(true)
    expect(res.apartment.layouts[0].walls.some((w) => w.thickness <= 0.14)).toBe(true)
  })
})
