import { Scene } from '../scene/Scene'
import { useUiStore } from '../store/uiStore'
import { DebugPanel } from './DebugPanel'
import { HelpOverlay } from './HelpOverlay'
import { Minimap } from './Minimap'
import { RoomLabelsOverlay } from './RoomLabelsOverlay'
import { CameraModeSwitch, HelpButton, Notice, ResetViewButton, RoomList } from './SceneControls'

/** 3D-сцена и всё, что лежит поверх неё: режимы камеры, «Вернуть вид», миникарта, подсказка. */
export function SceneArea({ mobile }: { mobile: boolean }) {
  const helpOpen = useUiStore((s) => s.helpOpen)

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Scene />
      <RoomLabelsOverlay />

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 md:p-4">
        {mobile ? (
          <div className="flex flex-col gap-2">
            <CameraModeSwitch stretch />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <RoomList />
              </div>
              <div className="flex shrink-0 gap-2">
                <ResetViewButton />
                <HelpButton />
              </div>
            </div>
            <Notice />
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <CameraModeSwitch />
              <div className="flex gap-2">
                <ResetViewButton />
                <HelpButton />
              </div>
            </div>
            <div className="flex">
              <RoomList />
            </div>
            <Notice />
          </div>
        )}

        {/* на телефоне подсказка занимает низ сцены, миникарта возвращается после её закрытия */}
        <div className="flex items-end justify-between gap-2">
          {!(mobile && helpOpen) && <Minimap />}
          <div className="ml-auto">
            <DebugPanel />
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0">
        <HelpOverlay mobile={mobile} />
      </div>
    </div>
  )
}
