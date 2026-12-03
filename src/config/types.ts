/** Точка на плане в метрах: [x, y]. Ось x — вправо, y — вниз (как на чертеже). */
export type Vec2 = [number, number]

export interface Opening {
  /** door — проём с дверным полотном, window — окно, opening — проём без двери */
  type: 'door' | 'window' | 'opening'
  /** расстояние от начала стены (from) до проёма */
  offset: number
  width: number
  height: number
  /** высота подоконника, только для окон */
  sill?: number
  /** входная дверь: цвет не зависит от выбранных межкомнатных дверей */
  entrance?: boolean
}

export interface WallDef {
  id: string
  from: Vec2
  to: Vec2
  thickness: number
  openings?: Opening[]
}

export interface RoomDef {
  id: string
  title: string
  /** контур комнаты по осям стен, обход в любую сторону */
  polygon: Vec2[]
  /** точка, где встаёт камера в режиме «Внутри» */
  viewpoint: Vec2
  /** куда камера смотрит из viewpoint */
  lookAt: Vec2
  /** мокрая зона: пол всегда плитка, не зависит от выбора */
  wet?: boolean
}

export interface KitchenRun {
  /** линия задней стенки шкафов */
  from: Vec2
  to: Vec2
  /** направление от стены в комнату: [1,0], [-1,0], [0,1] или [0,-1] */
  facing: Vec2
}

export type FurnitureType =
  | 'bed'
  | 'sofa'
  | 'table'
  | 'cabinet'
  | 'bathtub'
  | 'toilet'
  | 'sink'

export interface FurnitureDef {
  type: FurnitureType
  /** центр предмета на плане */
  at: Vec2
  /** [ширина, глубина, высота] до поворота */
  size: [number, number, number]
  /** поворот вокруг вертикали в градусах, кратно 90 */
  rotation?: number
}

export interface FocusPoint {
  /** точка, на которую смотрит камера */
  target: Vec2
  /** откуда смотреть в режиме «Внутри»; в «Обзоре» задаёт сторону подлёта */
  from: Vec2
  /** расстояние камеры в режиме «Обзор», по умолчанию 9 м */
  distance?: number
}

export interface LayoutDef {
  id: string
  title: string
  description: string
  price: number
  rooms: RoomDef[]
  /** внутренние стены */
  walls: WallDef[]
  /** ключ — id варианта из группы kitchenLayout */
  kitchen: Record<string, { runs: KitchenRun[] }>
  furniture: FurnitureDef[]
  /** ключи: doors, kitchen */
  focus: Record<string, FocusPoint>
}

export interface ApartmentDef {
  id: string
  code?: string
  title: string
  subtitle?: string
  floorInfo?: string
  area: number
  basePrice: number
  wallHeight: number
  /** происхождение объекта для импортированных планов */
  source?: 'builtin' | 'dxf' | 'dwg' | 'trace'
  createdAt?: string
  baseLayoutId?: string
  /** наружные стены, общие для всех планировок */
  shell: { walls: WallDef[] }
  layouts: LayoutDef[]
}

export type GroupId = 'floor' | 'walls' | 'doors' | 'kitchenLayout' | 'kitchenFronts'
export type FocusKey = 'layout' | 'finish' | 'floor' | 'walls' | 'doors' | 'kitchen' | 'kitchenFronts'

export interface OptionDef {
  id: string
  title: string
  description?: string
  /** доплата в рублях */
  price: number
  /** цвет превью и материала */
  color: string
  /** процедурная текстура пола */
  texture?: 'planks' | 'tiles'
}

export interface GroupDef {
  title: string
  /** куда переезжает камера при выборе */
  focus: FocusKey
  options: OptionDef[]
}

export interface PackageDef {
  id: string
  title: string
  description: string
  floor: string
  walls: string
  doors: string
}

export interface OptionsConfig {
  groups: Record<GroupId, GroupDef>
  packages: PackageDef[]
  wetFloor: { color: string; texture: 'planks' | 'tiles' }
}

export type StepId = 'layout' | 'package' | 'finish' | 'kitchen' | 'summary'

export interface StepDef {
  id: StepId
  /** короткое название для прогресса */
  short: string
  title: string
  hint: string
  /** куда посмотреть камерой при входе на шаг */
  focusOnEnter?: FocusKey
}

export interface Selection {
  layout: string
  floor: string
  walls: string
  doors: string
  kitchenLayout: string
  kitchenFronts: string
}
