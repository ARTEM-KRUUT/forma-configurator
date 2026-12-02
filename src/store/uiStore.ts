import { create } from 'zustand'
import { log } from './logStore'

const HELP_SEEN_KEY = 'configurator.helpSeen'

function helpSeen(): boolean {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

export type SheetSnap = 'collapsed' | 'half' | 'full'

interface UiState {
  /** подсказка по управлению; при первом запуске открыта */
  helpOpen: boolean
  /** положение нижнего листа на телефоне */
  sheet: SheetSnap
  openHelp: () => void
  closeHelp: () => void
  setSheet: (snap: SheetSnap) => void
}

export const useUiStore = create<UiState>((set) => ({
  helpOpen: !helpSeen(),
  sheet: 'half',
  openHelp: () => {
    log('help_open')
    set({ helpOpen: true })
  },
  closeHelp: () => {
    try {
      localStorage.setItem(HELP_SEEN_KEY, '1')
    } catch {
      // приватный режим: подсказка просто покажется снова
    }
    log('help_close')
    set({ helpOpen: false })
  },
  setSheet: (sheet) => set({ sheet }),
}))
