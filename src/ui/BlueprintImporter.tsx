import { useCallback, useMemo, useRef, useState } from 'react'
import type { ApartmentDef, Opening, Vec2, WallDef } from '../config/types'
import {
  buildDwgApartment,
  getUnderlayInMeters,
  parseDwgBuffer,
  type CadUnitKey,
  type DwgParsedDocument,
} from '../lib/dwgImport'
import { importDxf, type DxfImportResult, type LayerRole } from '../lib/dxfImport'
import { getBounds, polygonArea } from '../lib/geometry'
import { formatArea, formatPrice } from '../lib/price'
import { buildApartmentFromWalls, type RoomHint } from '../lib/roomDetect'
import { useConfigStore } from '../store/configStore'
import { ArrowLeftIcon, BrandMark, CloseIcon } from './icons'
import { PlanSvg } from './PlanSvg'

type ImporterTab = 'dxf' | 'trace'
type TraceTool = 'shell' | 'interior' | 'door' | 'window' | 'hint'

type CadSource =
  | { kind: 'dxf'; text: string }
  | { kind: 'dwg'; doc: DwgParsedDocument }

interface VectorUnderlay {
  fileName: string
  segments: { layer: string; role: LayerRole; from: Vec2; to: Vec2 }[]
  snapPoints: Vec2[]
  width: number
  height: number
}

const UNIT_OPTIONS: { key: CadUnitKey; label: string }[] = [
  { key: 'auto', label: 'Авто' },
  { key: 'mm', label: 'Миллиметры (мм)' },
  { key: 'cm', label: 'Сантиметры (см)' },
  { key: 'm', label: 'Метры (м)' },
  { key: 'in', label: 'Дюймы (25,4 мм)' },
  { key: 'ft', label: 'Футы (304,8 мм)' },
]

const UNIT_SHORT: Record<Exclude<CadUnitKey, 'auto'>, string> = {
  mm: 'мм',
  cm: 'см',
  m: 'м',
  in: 'дюймы',
  ft: 'футы',
}

const LAYER_ROLE_OPTIONS: { role: LayerRole | 'auto'; label: string }[] = [
  { role: 'auto', label: 'Авто' },
  { role: 'ext', label: 'Наружные стены' },
  { role: 'int', label: 'Перегородки' },
  { role: 'wall', label: 'Стены (все)' },
  { role: 'door', label: 'Двери' },
  { role: 'window', label: 'Окна' },
  { role: 'opening_mix', label: 'Двери и окна' },
  { role: 'rooms', label: 'Комнаты (текст)' },
  { role: 'ignore', label: 'Скрыть' },
]

const LAYER_ROLE_SHORT: Record<LayerRole, string> = {
  ext: 'наружные',
  int: 'перегородки',
  wall: 'стены',
  door: 'двери',
  window: 'окна',
  opening_mix: 'проёмы',
  rooms: 'комнаты',
  ignore: 'скрыт',
  generic: 'прочее',
}

interface TraceWall {
  id: string
  kind: 'shell' | 'interior'
  from: Vec2
  to: Vec2
  openings: Opening[]
}

interface TraceSnapshot {
  walls: TraceWall[]
  hints: RoomHint[]
}

const PRESET_ROOM_TITLES = [
  'Прихожая',
  'Кухня-гостиная',
  'Спальня',
  'Санузел',
  'Гостиная',
  'Кухня',
]

const GRID_STEP = 0.05 // 50 мм
const DEFAULT_VIEW_W = 12
const DEFAULT_VIEW_H = 9

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function snapToGrid(p: Vec2): Vec2 {
  return [
    round3(Math.round(p[0] / GRID_STEP) * GRID_STEP),
    round3(Math.round(p[1] / GRID_STEP) * GRID_STEP),
  ]
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function pointToSeg(p: Vec2, a: Vec2, b: Vec2): { dist: number; t: number; len: number; proj: Vec2 } {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) return { dist: dist(p, a), t: 0, len: 0, proj: a }
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (len * len)))
  const proj: Vec2 = [a[0] + dx * t, a[1] + dz * t]
  return { dist: dist(p, proj), t, len, proj }
}

function snapToOrtho(start: Vec2, raw: Vec2, enabled: boolean): Vec2 {
  const snapped = snapToGrid(raw)
  if (!enabled) return snapped
  const dx = snapped[0] - start[0]
  const dz = snapped[1] - start[1]
  const len = Math.hypot(dx, dz)
  if (len < 0.05) return snapped
  const angle = Math.abs(Math.atan2(dz, dx))
  const thresh = (14 * Math.PI) / 180
  if (angle < thresh || Math.abs(angle - Math.PI) < thresh) {
    return [snapped[0], start[1]]
  }
  if (Math.abs(angle - Math.PI / 2) < thresh) {
    return [start[0], snapped[1]]
  }
  return snapped
}

function makeBoxTemplate(): TraceSnapshot {
  return {
    walls: [
      {
        id: 't-shell-1',
        kind: 'shell',
        from: [1, 1],
        to: [8, 1],
        openings: [{ type: 'window', offset: 2.75, width: 1.5, sill: 0.8, height: 1.5 }],
      },
      { id: 't-shell-2', kind: 'shell', from: [8, 1], to: [8, 7], openings: [] },
      {
        id: 't-shell-3',
        kind: 'shell',
        from: [8, 7],
        to: [1, 7],
        openings: [{ type: 'door', offset: 1.2, width: 1.0, height: 2.1, entrance: true }],
      },
      { id: 't-shell-4', kind: 'shell', from: [1, 7], to: [1, 1], openings: [] },
    ],
    hints: [],
  }
}

export function BlueprintImporter() {
  const navigate = useConfigStore((s) => s.navigate)
  const openCatalog = useConfigStore((s) => s.openCatalog)
  const addCustomApartment = useConfigStore((s) => s.addCustomApartment)

  const [tab, setTab] = useState<ImporterTab>('dxf')
  const [projectTitle, setProjectTitle] = useState('Моя квартира')
  const [wallHeightInput, setWallHeightInput] = useState('2.8')

  // Состояние DWG/DXF-вкладки
  const [cadSource, setCadSource] = useState<CadSource | null>(null)
  const [dxfFileName, setDxfFileName] = useState<string | null>(null)
  const [dxfError, setDxfError] = useState<string | null>(null)
  const [dxfLoading, setDxfLoading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [cadUnit, setCadUnit] = useState<CadUnitKey>('auto')
  const [layerOverrides, setLayerOverrides] = useState<Record<string, LayerRole>>({})
  const [layersOpen, setLayersOpen] = useState(false)
  const dxfInputRef = useRef<HTMLInputElement>(null)

  // Состояние вкладки оцифровки
  const [traceTool, setTraceTool] = useState<TraceTool>('shell')
  const [orthoEnabled, setOrthoEnabled] = useState(true)
  const [traceState, setTraceState] = useState<TraceSnapshot>(() => makeBoxTemplate())
  const [history, setHistory] = useState<TraceSnapshot[]>([])
  const [drawStart, setDrawStart] = useState<Vec2 | null>(null)
  const [cursorWorld, setCursorWorld] = useState<Vec2 | null>(null)
  const [vectorUnderlay, setVectorUnderlay] = useState<VectorUnderlay | null>(null)

  const [hintLabel, setHintLabel] = useState('Прихожая')
  const [customHintLabel, setCustomHintLabel] = useState('')

  // Подложка PNG/JPG и калибровка масштаба
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null)
  const [bgImageSize, setBgImageSize] = useState<{ w: number; h: number } | null>(null)
  const [bgWorldSize, setBgWorldSize] = useState<{ w: number; h: number }>({ w: 10, h: 7.5 })
  const [bgOpacity, setBgOpacity] = useState(0.45)
  const [calibrating, setCalibrating] = useState(false)
  const [calibPoints, setCalibPoints] = useState<Vec2[]>([])
  const [calibMmInput, setCalibMmInput] = useState('7000')
  const bgInputRef = useRef<HTMLInputElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const wallHeight = useMemo(() => {
    const parsed = parseFloat(wallHeightInput.replace(',', '.'))
    if (!Number.isFinite(parsed)) return 2.8
    return Math.min(4.5, Math.max(2.2, parsed))
  }, [wallHeightInput])

  // Мгновенный пересчёт DWG/DXF при смене единиц, слоёв, названия или высоты потолка
  const cadBuild = useMemo<{ result: DxfImportResult | null; error: string | null }>(() => {
    if (!cadSource) return { result: null, error: null }
    try {
      if (cadSource.kind === 'dwg') {
        const res = buildDwgApartment(cadSource.doc, {
          title: projectTitle.trim() || 'Квартира из DWG',
          wallHeight,
          unit: cadUnit,
          layerOverrides,
        })
        return { result: res, error: null }
      }
      const res = importDxf(cadSource.text, {
        title: projectTitle.trim() || 'Квартира из DXF',
        wallHeight,
      })
      return { result: res, error: null }
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Не удалось пересчитать геометрию чертежа.',
      }
    }
  }, [cadSource, cadUnit, layerOverrides, projectTitle, wallHeight])

  const dxfResult = cadBuild.result
  const effectiveCadError = dxfError ?? cadBuild.error

  // Пересчёт квартиры из 2D-редактора
  const traceApartment: ApartmentDef | null = useMemo(() => {
    if (traceState.walls.length === 0) return null
    const shellWalls: WallDef[] = traceState.walls
      .filter((w) => w.kind === 'shell')
      .map((w) => ({
        id: w.id,
        from: w.from,
        to: w.to,
        thickness: 0.3,
        ...(w.openings.length > 0 ? { openings: w.openings } : {}),
      }))
    const interiorWalls: WallDef[] = traceState.walls
      .filter((w) => w.kind === 'interior')
      .map((w) => ({
        id: w.id,
        from: w.from,
        to: w.to,
        thickness: 0.12,
        ...(w.openings.length > 0 ? { openings: w.openings } : {}),
      }))
    if (shellWalls.length === 0 && interiorWalls.length === 0) return null
    const effectiveShell = shellWalls.length > 0 ? shellWalls : interiorWalls
    const effectiveInt = shellWalls.length > 0 ? interiorWalls : []
    return buildApartmentFromWalls({
      title: projectTitle.trim() || 'Оцифрованный план',
      source: 'trace',
      wallHeight,
      shellWalls: effectiveShell,
      interiorWalls: effectiveInt,
      roomHints: traceState.hints,
    })
  }, [traceState, projectTitle, wallHeight])

  const activeApartment = tab === 'dxf' ? dxfResult?.apartment ?? null : traceApartment

  const activeBounds = useMemo(() => {
    if (!activeApartment || activeApartment.shell.walls.length === 0) return null
    return getBounds(activeApartment)
  }, [activeApartment])

  const loadDxfContent = useCallback((text: string, name: string, suggestedTitle?: string) => {
    setDxfError(null)
    try {
      importDxf(text, { title: suggestedTitle ?? name.replace(/\.dxf$/i, ''), wallHeight: 2.8 })
      setCadSource({ kind: 'dxf', text })
      setCadUnit('auto')
      setLayerOverrides({})
      setLayersOpen(false)
      setDxfFileName(name)
      setProjectTitle(suggestedTitle ?? (name.replace(/\.dxf$/i, '') || 'Квартира из DXF'))
    } catch (err) {
      setCadSource(null)
      setDxfFileName(name)
      setDxfError(err instanceof Error ? err.message : 'Не удалось прочитать DXF-файл.')
    }
  }, [])

  const loadDwgContent = useCallback(
    async (buffer: ArrayBuffer, name: string, suggestedTitle?: string) => {
      setDxfError(null)
      try {
        const doc = await parseDwgBuffer(buffer)
        buildDwgApartment(doc, {
          title: suggestedTitle ?? name.replace(/\.dwg$/i, ''),
          wallHeight: 2.8,
        })
        setCadSource({ kind: 'dwg', doc })
        setCadUnit('auto')
        setLayerOverrides({})
        setLayersOpen(false)
        setDxfFileName(name)
        setProjectTitle(suggestedTitle ?? (name.replace(/\.dwg$/i, '') || 'Квартира из DWG'))
      } catch (err) {
        setCadSource(null)
        setDxfFileName(name)
        setDxfError(err instanceof Error ? err.message : 'Не удалось прочитать DWG-файл.')
      }
    },
    [],
  )

  const handleCadFile = useCallback(
    async (file: File) => {
      setDxfLoading(true)
      try {
        if (/\.dwg$/i.test(file.name)) {
          const buf = await file.arrayBuffer()
          await loadDwgContent(buf, file.name)
        } else {
          const text = await file.text()
          loadDxfContent(text, file.name)
        }
      } finally {
        setDxfLoading(false)
      }
    },
    [loadDwgContent, loadDxfContent],
  )

  const handleLoadSample = useCallback(
    async (sampleFile: 'sample-1room.dxf' | 'sample-2room.dxf' | 'RE-Aprt-ONEbd_AB.dwg', label: string) => {
      setDxfLoading(true)
      setDxfError(null)
      try {
        const url = `${import.meta.env.BASE_URL}samples/${sampleFile}`
        const res = await fetch(url)
        if (!res.ok) throw new Error(`Не удалось загрузить ${sampleFile}`)
        if (sampleFile.endsWith('.dwg')) {
          const buf = await res.arrayBuffer()
          await loadDwgContent(buf, sampleFile, label)
        } else {
          const text = await res.text()
          loadDxfContent(text, sampleFile, label)
        }
      } catch (err) {
        setDxfError(err instanceof Error ? err.message : 'Ошибка загрузки демонстрационного чертежа.')
      } finally {
        setDxfLoading(false)
      }
    },
    [loadDwgContent, loadDxfContent],
  )

  const handleOpenAsVectorUnderlay = useCallback(() => {
    if (!cadSource || cadSource.kind !== 'dwg') return
    const raw = getUnderlayInMeters(cadSource.doc, { unit: cadUnit, layerOverrides })
    const ox = 0.6 - raw.bounds.minX
    const oz = 0.6 - raw.bounds.minZ
    const shift = (p: Vec2): Vec2 => [round3(p[0] + ox), round3(p[1] + oz)]
    const shiftedSegs = raw.segments.map((s) => ({
      ...s,
      from: shift(s.from),
      to: shift(s.to),
    }))
    const shiftedSnaps = raw.snapPoints.map(shift)
    const width = round3(Math.max(DEFAULT_VIEW_W, raw.bounds.maxX - raw.bounds.minX + 1.2))
    const height = round3(Math.max(DEFAULT_VIEW_H, raw.bounds.maxZ - raw.bounds.minZ + 1.2))
    setVectorUnderlay({
      fileName: dxfFileName ?? 'plan.dwg',
      segments: shiftedSegs,
      snapPoints: shiftedSnaps,
      width,
      height,
    })
    setBgImageUrl(null)
    setBgImageSize(null)
    setCalibrating(false)
    setCalibPoints([])
    setDrawStart(null)
    setTraceState({ walls: [], hints: [] })
    setHistory([])
    setTab('trace')
  }, [cadSource, cadUnit, dxfFileName, layerOverrides])

  // Операции 2D-редактора с историей
  const commitTrace = useCallback(
    (updater: (prev: TraceSnapshot) => TraceSnapshot) => {
      setTraceState((prev) => {
        setHistory((h) => [...h.slice(-29), prev])
        return updater(prev)
      })
    },
    [],
  )

  const handleUndo = useCallback(() => {
    if (drawStart) {
      setDrawStart(null)
      return
    }
    setHistory((h) => {
      if (h.length === 0) return h
      const prev = h[h.length - 1]
      setTraceState(prev)
      return h.slice(0, -1)
    })
  }, [drawStart])

  const handleClearTrace = useCallback(() => {
    setDrawStart(null)
    commitTrace(() => ({ walls: [], hints: [] }))
  }, [commitTrace])

  const handleTemplateBox = useCallback(() => {
    setDrawStart(null)
    commitTrace(() => makeBoxTemplate())
  }, [commitTrace])

  const viewWidth = Math.max(
    DEFAULT_VIEW_W,
    bgImageUrl ? bgWorldSize.w + 1 : 0,
    vectorUnderlay ? vectorUnderlay.width : 0,
  )
  const viewHeight = Math.max(
    DEFAULT_VIEW_H,
    bgImageUrl ? bgWorldSize.h + 1 : 0,
    vectorUnderlay ? vectorUnderlay.height : 0,
  )

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Vec2 | null => {
      const svg = svgRef.current
      if (!svg) return null
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      // viewBox="0 0 viewWidth viewHeight" с preserveAspectRatio="xMidYMid meet"
      const scale = Math.min(rect.width / viewWidth, rect.height / viewHeight)
      const renderedW = viewWidth * scale
      const renderedH = viewHeight * scale
      const offsetX = rect.left + (rect.width - renderedW) / 2
      const offsetY = rect.top + (rect.height - renderedH) / 2
      const wx = (clientX - offsetX) / scale
      const wz = (clientY - offsetY) / scale
      return [round3(wx), round3(wz)]
    },
    [viewWidth, viewHeight],
  )

  const findNearestSnap = useCallback(
    (raw: Vec2): Vec2 | null => {
      let best: Vec2 | null = null
      let bestDist = 0.16
      for (const w of traceState.walls) {
        for (const p of [w.from, w.to]) {
          const d = dist(raw, p)
          if (d <= bestDist) {
            bestDist = d
            best = p
          }
        }
      }
      if (vectorUnderlay) {
        for (const p of vectorUnderlay.snapPoints) {
          const d = dist(raw, p)
          if (d <= bestDist) {
            bestDist = d
            best = p
          }
        }
      }
      return best
    },
    [traceState.walls, vectorUnderlay],
  )

  const snapVertexOrGrid = useCallback(
    (raw: Vec2): Vec2 => findNearestSnap(raw) ?? snapToGrid(raw),
    [findNearestSnap],
  )

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      const raw = clientToWorld(e.clientX, e.clientY)
      if (!raw) return
      if (calibrating) {
        setCursorWorld(raw)
        return
      }
      if (drawStart) {
        setCursorWorld(findNearestSnap(raw) ?? snapToOrtho(drawStart, raw, orthoEnabled))
      } else {
        setCursorWorld(snapVertexOrGrid(raw))
      }
    },
    [calibrating, clientToWorld, drawStart, findNearestSnap, orthoEnabled, snapVertexOrGrid],
  )

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const raw = clientToWorld(e.clientX, e.clientY)
      if (!raw) return

      if (calibrating) {
        setCalibPoints((pts) => (pts.length >= 2 ? [raw] : [...pts, raw]))
        return
      }

      if (traceTool === 'shell' || traceTool === 'interior') {
        if (!drawStart) {
          setDrawStart(snapVertexOrGrid(raw))
          return
        }
        const endPt = findNearestSnap(raw) ?? snapToOrtho(drawStart, raw, orthoEnabled)
        if (dist(drawStart, endPt) < 0.2) {
          setDrawStart(null)
          return
        }
        const newWall: TraceWall = {
          id: `t-${traceTool}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          kind: traceTool,
          from: drawStart,
          to: endPt,
          openings: [],
        }
        commitTrace((prev) => ({ ...prev, walls: [...prev.walls, newWall] }))
        setDrawStart(null)
        return
      }

      if (traceTool === 'door' || traceTool === 'window') {
        let bestWallIdx = -1
        let bestProj: { dist: number; t: number; len: number } | null = null
        traceState.walls.forEach((w, idx) => {
          const res = pointToSeg(raw, w.from, w.to)
          if (res.dist <= 0.45 && (!bestProj || res.dist < bestProj.dist)) {
            bestProj = res
            bestWallIdx = idx
          }
        })
        if (bestWallIdx < 0 || !bestProj) return

        const projInfo = bestProj as { dist: number; t: number; len: number }
        const targetWall = traceState.walls[bestWallIdx]
        const defaultWidth = traceTool === 'door' ? 0.9 : 1.5
        const width = Math.min(defaultWidth, Math.max(0.5, projInfo.len - 0.1))
        if (projInfo.len < 0.6) return
        const centerAlong = projInfo.t * projInfo.len
        const maxOffset = Math.max(0, projInfo.len - width)
        const offset = round3(Math.max(0, Math.min(maxOffset, centerAlong - width / 2)))

        const overlaps = targetWall.openings.some(
          (op) => offset < op.offset + op.width + 0.05 && offset + width + 0.05 > op.offset,
        )
        if (overlaps) return

        const hasEntranceAlready = traceState.walls.some((w) =>
          w.openings.some((op) => op.type === 'door' && op.entrance),
        )
        const newOpening: Opening =
          traceTool === 'door'
            ? {
                type: 'door',
                offset,
                width,
                height: 2.1,
                ...(targetWall.kind === 'shell' && !hasEntranceAlready ? { entrance: true } : {}),
              }
            : {
                type: 'window',
                offset,
                width,
                sill: 0.8,
                height: 1.5,
              }

        commitTrace((prev) => ({
          ...prev,
          walls: prev.walls.map((w, i) =>
            i === bestWallIdx ? { ...w, openings: [...w.openings, newOpening] } : w,
          ),
        }))
        return
      }

      if (traceTool === 'hint') {
        const title = (customHintLabel.trim() || hintLabel).trim()
        if (!title) return
        commitTrace((prev) => ({
          ...prev,
          hints: [...prev.hints, { position: snapToGrid(raw), title }],
        }))
      }
    },
    [
      calibPoints,
      clientToWorld,
      commitTrace,
      customHintLabel,
      drawStart,
      findNearestSnap,
      hintLabel,
      orthoEnabled,
      snapVertexOrGrid,
      traceState.walls,
      traceTool,
    ],
  )

  const handleBgImageFile = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null
      if (!dataUrl) return
      const img = new Image()
      img.onload = () => {
        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight)
        const initialH = 7.5
        const initialW = round3(initialH * aspect)
        setBgImageUrl(dataUrl)
        setBgImageSize({ w: img.naturalWidth, h: img.naturalHeight })
        setBgWorldSize({ w: initialW, h: initialH })
        setCalibPoints([])
        setCalibrating(false)
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }, [])

  const applyCalibration = useCallback(() => {
    if (calibPoints.length < 2) return
    const currentDistM = dist(calibPoints[0], calibPoints[1])
    const realMm = parseFloat(calibMmInput.replace(',', '.'))
    if (!Number.isFinite(realMm) || realMm < 200 || currentDistM < 0.05) return
    const realM = realMm / 1000
    const factor = realM / currentDistM
    setBgWorldSize((prev) => ({
      w: round3(prev.w * factor),
      h: round3(prev.h * factor),
    }))
    setCalibrating(false)
    setCalibPoints([])
  }, [calibMmInput, calibPoints])

  const handleSaveAndOpen = useCallback(() => {
    if (!activeApartment) return
    const finalApt: ApartmentDef = {
      ...activeApartment,
      id: `custom-${Date.now().toString(36)}`,
      title: projectTitle.trim() || activeApartment.title,
      wallHeight,
    }
    addCustomApartment(finalApt, true)
  }, [activeApartment, addCustomApartment, projectTitle, wallHeight])

  const rooms = activeApartment?.layouts[0]?.rooms ?? []

  return (
    <div className="h-dvh w-full overflow-y-auto bg-surface text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex cursor-pointer items-center gap-2 text-left"
            >
              <BrandMark className="text-navy" />
              <span className="text-[15px] font-semibold text-navy">FORMA</span>
            </button>
            <span className="hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />
            <span className="hidden truncate text-[13px] text-muted sm:inline">
              Загрузка и оцифровка чертежа
            </span>
          </div>

          <nav aria-label="Навигация" className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCatalog}
              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              Каталог
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              На главную
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <button
          type="button"
          onClick={openCatalog}
          className="mb-3 inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeftIcon width="15" height="15" />
          В каталог квартир
        </button>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-navy sm:text-3xl">
              Своя планировка для 3D-конфигуратора
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-muted">
              Загрузите файл AutoCAD (.dwg или .dxf) либо обведите растровый план (PNG, JPG). Конфигуратор
              распознает комнаты, подберёт кухню и построит 3D-модель.
            </p>
          </div>
        </div>

        <div className="mt-5 inline-flex rounded-xl border border-line bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('dxf')}
            className={`cursor-pointer rounded-lg px-4 py-2 text-[14px] font-medium transition-colors ${
              tab === 'dxf' ? 'bg-navy text-white' : 'text-muted hover:text-ink'
            }`}
          >
            Загрузить DWG / DXF
          </button>
          <button
            type="button"
            onClick={() => setTab('trace')}
            className={`cursor-pointer rounded-lg px-4 py-2 text-[14px] font-medium transition-colors ${
              tab === 'trace' ? 'bg-navy text-white' : 'text-muted hover:text-ink'
            }`}
          >
            Оцифровать план (PNG / JPG)
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Левая часть: импорт или 2D-редактор */}
          <div className="space-y-4 lg:col-span-7">
            {tab === 'dxf' ? (
              <section className="rounded-2xl border border-line bg-white p-5">
                <h2 className="text-[16px] font-semibold text-navy">Файл чертежа AutoCAD (.dwg / .dxf)</h2>
                <p className="mt-1 text-[13px] text-muted">
                  Поддерживаются бинарные .dwg (AutoCAD 2000–2018 через локальный WASM) и ASCII .dxf в миллиметрах,
                  сантиметрах, метрах и дюймах.
                </p>

                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragOver(true)
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOver(false)
                    const file = e.dataTransfer.files?.[0]
                    if (file) void handleCadFile(file)
                  }}
                  className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                    dragOver ? 'border-accent bg-accent-soft/50' : 'border-line bg-surface/60'
                  }`}
                >
                  <input
                    ref={dxfInputRef}
                    type="file"
                    accept=".dwg,.dxf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void handleCadFile(file)
                    }}
                  />
                  <p className="text-[14px] font-medium text-ink">
                    Перетащите файл .dwg или .dxf сюда либо выберите на диске
                  </p>
                  <p className="mt-1 text-[12px] text-muted">
                    Обрабатывается полностью в браузере, поддерживает блоки (INSERT) и двойные линии стен
                  </p>
                  <button
                    type="button"
                    onClick={() => dxfInputRef.current?.click()}
                    disabled={dxfLoading}
                    className="mt-4 cursor-pointer rounded-lg bg-navy px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-navy-light disabled:opacity-60"
                  >
                    {dxfLoading ? 'Чтение чертежа (WASM)...' : 'Выбрать файл DWG / DXF'}
                  </button>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <div className="text-[13px] font-medium text-ink">Демонстрационные чертежи</div>
                  <div className="mt-2.5 flex flex-wrap gap-3">
                    <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft/35 p-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleLoadSample('RE-Aprt-ONEbd_AB.dwg', 'Квартира из AutoCAD (DWG)')
                        }
                        className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-[13px] font-medium text-navy shadow-xs transition-colors hover:bg-accent hover:text-white"
                      >
                        Реальный AutoCAD (.dwg)
                      </button>
                      <a
                        href={`${import.meta.env.BASE_URL}samples/RE-Aprt-ONEbd_AB.dwg`}
                        download="RE-Aprt-ONEbd_AB.dwg"
                        className="px-2 text-[12px] text-accent underline-offset-2 hover:underline"
                      >
                        Скачать .dwg
                      </a>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-line bg-surface/60 p-2">
                      <button
                        type="button"
                        onClick={() => void handleLoadSample('sample-1room.dxf', '1-комнатная · 42 м²')}
                        className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-[13px] font-medium text-navy shadow-xs transition-colors hover:bg-accent-soft hover:text-accent"
                      >
                        1-комнатная · 42 м²
                      </button>
                      <a
                        href={`${import.meta.env.BASE_URL}samples/sample-1room.dxf`}
                        download="sample-1room.dxf"
                        className="px-2 text-[12px] text-accent underline-offset-2 hover:underline"
                      >
                        Скачать .dxf
                      </a>
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-line bg-surface/60 p-2">
                      <button
                        type="button"
                        onClick={() => void handleLoadSample('sample-2room.dxf', '2-комнатная · 65 м²')}
                        className="cursor-pointer rounded-lg bg-white px-3 py-1.5 text-[13px] font-medium text-navy shadow-xs transition-colors hover:bg-accent-soft hover:text-accent"
                      >
                        2-комнатная · 65 м²
                      </button>
                      <a
                        href={`${import.meta.env.BASE_URL}samples/sample-2room.dxf`}
                        download="sample-2room.dxf"
                        className="px-2 text-[12px] text-accent underline-offset-2 hover:underline"
                      >
                        Скачать .dxf
                      </a>
                    </div>
                  </div>
                </div>

                {effectiveCadError && (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
                    {effectiveCadError}
                  </div>
                )}

                {cadSource?.kind === 'dwg' && (
                  <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface/50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-[12px]">
                        <span className="font-medium text-muted">Единицы чертежа:</span>
                        <select
                          value={cadUnit}
                          onChange={(e) => setCadUnit(e.target.value as CadUnitKey)}
                          className="h-8 rounded-lg border border-line bg-white px-2.5 text-[12px] text-ink"
                        >
                          {UNIT_OPTIONS.map((u) => (
                            <option key={u.key} value={u.key}>
                              {u.key === 'auto'
                                ? `Авто (${UNIT_SHORT[cadSource.doc.detectedUnit]})`
                                : u.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLayersOpen((v) => !v)}
                          className="cursor-pointer rounded-lg border border-line bg-white px-3 py-1.5 text-[12px] font-medium text-ink transition-colors hover:border-accent"
                        >
                          {layersOpen
                            ? `Скрыть слои (${cadSource.doc.layers.length})`
                            : `Настроить слои (${cadSource.doc.layers.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenAsVectorUnderlay}
                          className="cursor-pointer rounded-lg border border-accent bg-accent-soft/60 px-3 py-1.5 text-[12px] font-medium text-accent transition-colors hover:bg-accent hover:text-white"
                        >
                          Открыть как векторную подложку в 2D-редакторе
                        </button>
                      </div>
                    </div>

                    {layersOpen && (
                      <div className="max-h-56 overflow-y-auto rounded-lg border border-line bg-white">
                        <table className="w-full text-left text-[12px]">
                          <thead className="sticky top-0 bg-surface text-muted">
                            <tr>
                              <th className="px-3 py-1.5 font-medium">Слой AutoCAD</th>
                              <th className="px-3 py-1.5 font-medium">Объектов</th>
                              <th className="px-3 py-1.5 font-medium">Назначение</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {cadSource.doc.layers.map((layer) => {
                              const currentVal = layerOverrides[layer.name] ?? 'auto'
                              return (
                                <tr key={layer.name}>
                                  <td className="px-3 py-1.5 font-medium text-ink">{layer.name}</td>
                                  <td className="px-3 py-1.5 tabular-nums text-muted">{layer.count}</td>
                                  <td className="px-3 py-1.5">
                                    <select
                                      value={currentVal}
                                      onChange={(e) => {
                                        const val = e.target.value as LayerRole | 'auto'
                                        setLayerOverrides((prev) => {
                                          const next = { ...prev }
                                          if (val === 'auto') delete next[layer.name]
                                          else next[layer.name] = val
                                          return next
                                        })
                                      }}
                                      className="h-7 rounded-md border border-line bg-surface px-2 text-[12px] text-ink"
                                    >
                                      {LAYER_ROLE_OPTIONS.map((opt) => (
                                        <option key={opt.role} value={opt.role}>
                                          {opt.role === 'auto'
                                            ? `Авто (${LAYER_ROLE_SHORT[layer.detectedRole]})`
                                            : opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {dxfResult && (
                  <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-navy">
                        Файл: {dxfFileName}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[12px] text-muted">
                        Масштаб в метры: ×{dxfResult.stats.scaleToMeters}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-5">
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-muted">Наружные</div>
                        <div className="font-semibold text-ink">{dxfResult.stats.shellWalls}</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-muted">Перегородки</div>
                        <div className="font-semibold text-ink">{dxfResult.stats.interiorWalls}</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-muted">Окна</div>
                        <div className="font-semibold text-ink">{dxfResult.stats.windows}</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-muted">Двери</div>
                        <div className="font-semibold text-ink">{dxfResult.stats.doors}</div>
                      </div>
                      <div className="rounded-lg bg-white p-2">
                        <div className="text-muted">Комнаты</div>
                        <div className="font-semibold text-ink">{dxfResult.stats.rooms}</div>
                      </div>
                    </div>

                    {dxfResult.warnings.length > 0 && (
                      <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                        {dxfResult.warnings.map((w, i) => (
                          <li key={i}>· {w}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            ) : (
              <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
                {/* Подложка и калибровка */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) handleBgImageFile(file)
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="cursor-pointer rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                    >
                      {bgImageUrl ? 'Заменить подложку' : 'Загрузить PNG / JPG'}
                    </button>

                    {vectorUnderlay && (
                      <button
                        type="button"
                        onClick={() => setVectorUnderlay(null)}
                        className="cursor-pointer rounded-lg border border-accent/30 bg-accent-soft/50 px-2.5 py-1.5 text-[12px] font-medium text-accent hover:bg-accent-soft"
                      >
                        Убрать CAD-подложку ({vectorUnderlay.fileName})
                      </button>
                    )}

                    {bgImageUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setCalibrating((c) => !c)
                            setCalibPoints([])
                            setDrawStart(null)
                          }}
                          className={`cursor-pointer rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                            calibrating
                              ? 'bg-accent text-white'
                              : 'border border-line bg-white text-ink hover:border-accent'
                          }`}
                        >
                          {calibrating ? 'Отмена калибровки' : 'Калибровка масштаба'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBgImageUrl(null)
                            setBgImageSize(null)
                            setCalibrating(false)
                            setCalibPoints([])
                          }}
                          className="cursor-pointer rounded-lg px-2 py-1.5 text-[12px] text-muted hover:text-ink"
                        >
                          Убрать фон
                        </button>
                      </>
                    )}
                  </div>

                  {bgImageUrl && (
                    <label className="flex items-center gap-2 text-[12px] text-muted">
                      Прозрачность
                      <input
                        type="range"
                        min={0.15}
                        max={0.85}
                        step={0.05}
                        value={bgOpacity}
                        onChange={(e) => setBgOpacity(Number(e.target.value))}
                        className="w-20 accent-accent"
                      />
                    </label>
                  )}
                </div>

                {calibrating && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2.5 text-[13px]">
                    <span className="text-navy">
                      {calibPoints.length === 0 && 'Укажите 1-ю точку известного размера на плане'}
                      {calibPoints.length === 1 && 'Укажите 2-ю точку на плане'}
                      {calibPoints.length === 2 && 'Введите реальное расстояние между точками (мм):'}
                    </span>
                    {calibPoints.length === 2 && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={calibMmInput}
                          onChange={(e) => setCalibMmInput(e.target.value)}
                          className="w-24 rounded-lg border border-line bg-white px-2.5 py-1 text-[13px] tabular-nums"
                          min={200}
                          step={50}
                        />
                        <span className="text-[12px] text-muted">мм</span>
                        <button
                          type="button"
                          onClick={applyCalibration}
                          className="cursor-pointer rounded-lg bg-navy px-3 py-1 text-[12px] font-medium text-white hover:bg-navy-light"
                        >
                          Применить
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Панель инструментов */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['shell', 'Наружная стена'],
                        ['interior', 'Перегородка'],
                        ['door', 'Дверь'],
                        ['window', 'Окно'],
                        ['hint', 'Подпись комнаты'],
                      ] as [TraceTool, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTraceTool(id)
                          setDrawStart(null)
                          setCalibrating(false)
                        }}
                        className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                          traceTool === id
                            ? 'bg-navy text-white'
                            : 'border border-line bg-surface text-ink hover:border-accent'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="mr-1 flex cursor-pointer items-center gap-1.5 text-[12px] text-muted">
                      <input
                        type="checkbox"
                        checked={orthoEnabled}
                        onChange={(e) => setOrthoEnabled(e.target.checked)}
                        className="accent-accent"
                      />
                      90°
                    </label>
                    <button
                      type="button"
                      onClick={handleTemplateBox}
                      className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-accent hover:text-accent"
                    >
                      Шаблон коробки 7×6 м
                    </button>
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={history.length === 0 && !drawStart}
                      className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-ink hover:border-accent disabled:opacity-40"
                    >
                      Отменить
                    </button>
                    <button
                      type="button"
                      onClick={handleClearTrace}
                      disabled={traceState.walls.length === 0 && traceState.hints.length === 0}
                      className="cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-medium text-muted hover:text-ink disabled:opacity-40"
                    >
                      Очистить
                    </button>
                  </div>
                </div>

                {traceTool === 'hint' && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface/60 p-2.5">
                    <span className="mr-1 text-[12px] text-muted">Название:</span>
                    {PRESET_ROOM_TITLES.map((title) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => {
                          setHintLabel(title)
                          setCustomHintLabel('')
                        }}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[12px] ${
                          !customHintLabel && hintLabel === title
                            ? 'bg-accent text-white'
                            : 'bg-white text-ink hover:bg-accent-soft'
                        }`}
                      >
                        {title}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={customHintLabel}
                      onChange={(e) => setCustomHintLabel(e.target.value)}
                      placeholder="Своё название"
                      className="ml-auto w-36 rounded-lg border border-line bg-white px-2.5 py-1 text-[12px]"
                    />
                  </div>
                )}

                {/* Интерактивный SVG-холст */}
                <div className="mt-3 overflow-hidden rounded-xl border border-line bg-surface">
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${viewWidth} ${viewHeight}`}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerLeave={() => setCursorWorld(null)}
                    onClick={handleCanvasClick}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setDrawStart(null)
                    }}
                    className="block aspect-[4/3] w-full cursor-crosshair select-none bg-white"
                  >
                    <defs>
                      <pattern id="grid50" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
                        <path
                          d="M 0.5 0 L 0 0 0 0.5"
                          fill="none"
                          stroke="#eceae4"
                          strokeWidth="0.015"
                        />
                      </pattern>
                      <pattern id="grid1000" width="1" height="1" patternUnits="userSpaceOnUse">
                        <rect width="1" height="1" fill="url(#grid50)" />
                        <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#dedbd3" strokeWidth="0.025" />
                      </pattern>
                    </defs>

                    <rect width={viewWidth} height={viewHeight} fill="url(#grid1000)" />

                    {bgImageUrl && (
                      <image
                        href={bgImageUrl}
                        x={0.5}
                        y={0.5}
                        width={bgWorldSize.w}
                        height={bgWorldSize.h}
                        opacity={bgOpacity}
                        preserveAspectRatio="none"
                        pointerEvents="none"
                      />
                    )}

                    {vectorUnderlay && (
                      <g pointerEvents="none" opacity={0.75}>
                        {vectorUnderlay.segments.map((s, idx) => (
                          <line
                            key={idx}
                            x1={s.from[0]}
                            y1={s.from[1]}
                            x2={s.to[0]}
                            y2={s.to[1]}
                            stroke={
                              s.role === 'ext' || s.role === 'int' || s.role === 'wall'
                                ? '#64748b'
                                : s.role === 'door' || s.role === 'window' || s.role === 'opening_mix'
                                  ? '#1E5FA8'
                                  : '#cbd5e1'
                            }
                            strokeWidth={
                              s.role === 'ext' || s.role === 'int' || s.role === 'wall' ? 0.035 : 0.02
                            }
                          />
                        ))}
                        {vectorUnderlay.snapPoints.map((pt, idx) => (
                          <circle key={idx} cx={pt[0]} cy={pt[1]} r={0.03} fill="#94a3b8" />
                        ))}
                      </g>
                    )}

                    {/* Нарисованные стены и проёмы */}
                    {traceState.walls.map((w) => {
                      const dx = w.to[0] - w.from[0]
                      const dz = w.to[1] - w.from[1]
                      const len = Math.hypot(dx, dz) || 1
                      const thick = w.kind === 'shell' ? 0.24 : 0.12
                      return (
                        <g key={w.id}>
                          <line
                            x1={w.from[0]}
                            y1={w.from[1]}
                            x2={w.to[0]}
                            y2={w.to[1]}
                            stroke={w.kind === 'shell' ? '#0D1B2A' : '#4b5563'}
                            strokeWidth={thick}
                            strokeLinecap="square"
                          />
                          {w.openings.map((op, idx) => {
                            const x1 = w.from[0] + (dx / len) * op.offset
                            const y1 = w.from[1] + (dz / len) * op.offset
                            const x2 = w.from[0] + (dx / len) * (op.offset + op.width)
                            const y2 = w.from[1] + (dz / len) * (op.offset + op.width)
                            return (
                              <line
                                key={idx}
                                x1={x1}
                                y1={y1}
                                x2={x2}
                                y2={y2}
                                stroke={op.type === 'window' ? '#60a5fa' : '#f59e0b'}
                                strokeWidth={thick + 0.04}
                              />
                            )
                          })}
                          <circle cx={w.from[0]} cy={w.from[1]} r={0.07} fill="#1E5FA8" />
                          <circle cx={w.to[0]} cy={w.to[1]} r={0.07} fill="#1E5FA8" />
                        </g>
                      )
                    })}

                    {/* Подписи комнат */}
                    {traceState.hints.map((h, idx) => (
                      <g key={idx}>
                        <circle cx={h.position[0]} cy={h.position[1]} r={0.09} fill="#1E5FA8" />
                        <text
                          x={h.position[0]}
                          y={h.position[1] - 0.16}
                          textAnchor="middle"
                          fontSize="0.28"
                          fontWeight="600"
                          fill="#0D1B2A"
                        >
                          {h.title}
                        </text>
                      </g>
                    ))}

                    {/* Призрачная линия при рисовании стены */}
                    {drawStart && cursorWorld && (
                      <g pointerEvents="none">
                        <line
                          x1={drawStart[0]}
                          y1={drawStart[1]}
                          x2={cursorWorld[0]}
                          y2={cursorWorld[1]}
                          stroke="#1E5FA8"
                          strokeWidth={traceTool === 'shell' ? 0.22 : 0.12}
                          strokeDasharray="0.16 0.12"
                        />
                        <circle cx={drawStart[0]} cy={drawStart[1]} r={0.09} fill="#1E5FA8" />
                        <circle cx={cursorWorld[0]} cy={cursorWorld[1]} r={0.09} fill="#1E5FA8" />
                        <text
                          x={(drawStart[0] + cursorWorld[0]) / 2}
                          y={(drawStart[1] + cursorWorld[1]) / 2 - 0.2}
                          textAnchor="middle"
                          fontSize="0.28"
                          fontWeight="600"
                          fill="#1E5FA8"
                        >
                          {Math.round(dist(drawStart, cursorWorld) * 1000)} мм
                        </text>
                      </g>
                    )}

                    {/* Точки калибровки */}
                    {calibrating &&
                      calibPoints.map((pt, i) => (
                        <circle key={i} cx={pt[0]} cy={pt[1]} r={0.12} fill="#1E5FA8" />
                      ))}
                    {calibrating && calibPoints.length === 1 && cursorWorld && (
                      <line
                        x1={calibPoints[0][0]}
                        y1={calibPoints[0][1]}
                        x2={cursorWorld[0]}
                        y2={cursorWorld[1]}
                        stroke="#1E5FA8"
                        strokeWidth={0.05}
                        strokeDasharray="0.15 0.1"
                      />
                    )}
                    {calibrating && calibPoints.length === 2 && (
                      <line
                        x1={calibPoints[0][0]}
                        y1={calibPoints[0][1]}
                        x2={calibPoints[1][0]}
                        y2={calibPoints[1][1]}
                        stroke="#1E5FA8"
                        strokeWidth={0.06}
                      />
                    )}

                    {!drawStart && !calibrating && cursorWorld && (
                      <circle
                        cx={cursorWorld[0]}
                        cy={cursorWorld[1]}
                        r={0.07}
                        fill="none"
                        stroke="#1E5FA8"
                        strokeWidth={0.03}
                        pointerEvents="none"
                      />
                    )}
                  </svg>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                  <span>
                    Шаг сетки 50 мм. Клик по холсту начинает и завершает стену, клик по стене ставит
                    дверь или окно.
                  </span>
                  {bgImageSize && (
                    <span>
                      Подложка: {bgImageSize.w}×{bgImageSize.h} px ({Math.round(bgWorldSize.w * 1000)}×
                      {Math.round(bgWorldSize.h * 1000)} мм)
                    </span>
                  )}
                </div>

                {traceState.hints.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {traceState.hints.map((h, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[12px] text-ink"
                      >
                        {h.title}
                        <button
                          type="button"
                          onClick={() =>
                            commitTrace((prev) => ({
                              ...prev,
                              hints: prev.hints.filter((_, i) => i !== idx),
                            }))
                          }
                          className="cursor-pointer text-muted hover:text-ink"
                          aria-label={`Удалить подпись ${h.title}`}
                        >
                          <CloseIcon width="12" height="12" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Правая панель: параметры проекта, SVG-превью и список комнат */}
          <aside className="lg:col-span-5">
            <div className="rounded-2xl border border-line bg-white p-5">
              <h2 className="text-[16px] font-semibold text-navy">Параметры и предпросмотр</h2>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className="text-[12px] font-medium text-muted">Название проекта</span>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="Моя квартира"
                    className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] text-ink"
                  />
                </label>

                <label className="block">
                  <span className="text-[12px] font-medium text-muted">Высота потолка, м</span>
                  <input
                    type="number"
                    value={wallHeightInput}
                    onChange={(e) => setWallHeightInput(e.target.value)}
                    min={2.2}
                    max={4.5}
                    step={0.1}
                    className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[14px] tabular-nums text-ink"
                  />
                </label>
              </div>

              <div className="mt-4 flex h-56 items-center justify-center rounded-xl border border-line bg-surface p-3">
                {activeApartment && activeApartment.layouts[0] ? (
                  <PlanSvg
                    apartment={activeApartment}
                    layout={activeApartment.layouts[0]}
                    kitchenRuns={activeApartment.layouts[0].kitchen.linear?.runs}
                    padding={0.45}
                    className="h-full w-full"
                  />
                ) : (
                  <p className="px-4 text-center text-[13px] text-muted">
                    Загрузите DXF-чертёж или нарисуйте контур стен, чтобы увидеть распознанный план.
                  </p>
                )}
              </div>

              {activeApartment && activeBounds && (
                <>
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-surface p-3 text-[12px]">
                    <div>
                      <div className="text-muted">Габариты</div>
                      <div className="mt-0.5 font-semibold tabular-nums text-ink">
                        {Math.round(activeBounds.w * 1000)} × {Math.round(activeBounds.d * 1000)} мм
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Площадь</div>
                      <div className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatArea(activeApartment.area)}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted">Оценка базы</div>
                      <div className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatPrice(activeApartment.basePrice)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-2 text-[13px] font-semibold text-navy">
                      Распознанные помещения ({rooms.length})
                    </div>
                    <div className="overflow-hidden rounded-xl border border-line">
                      <table className="w-full text-left text-[12px]">
                        <thead className="bg-surface text-muted">
                          <tr>
                            <th className="px-3 py-2 font-medium">Название</th>
                            <th className="px-3 py-2 font-medium">Площадь</th>
                            <th className="px-3 py-2 font-medium">Зона</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {rooms.map((room) => {
                            const area = Math.abs(polygonArea(room.polygon))
                            return (
                              <tr key={room.id} className="bg-white">
                                <td className="px-3 py-2 font-medium text-ink">{room.title}</td>
                                <td className="px-3 py-2 tabular-nums text-ink">
                                  {formatArea(Math.round(area * 10) / 10)}
                                </td>
                                <td className="px-3 py-2">
                                  <span
                                    className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                      room.wet
                                        ? 'bg-accent-soft text-accent'
                                        : 'bg-surface text-muted'
                                    }`}
                                  >
                                    {room.wet ? 'Мокрая' : 'Сухая'}
                                  </span>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={handleSaveAndOpen}
                disabled={!activeApartment || rooms.length === 0}
                className="mt-5 h-11 w-full cursor-pointer rounded-lg bg-navy px-4 text-[14px] font-medium text-white transition-colors hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                Сохранить и открыть в 3D-конфигураторе
              </button>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
