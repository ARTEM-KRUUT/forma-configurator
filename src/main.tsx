import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/inter'
import './index.css'
import { App } from './App'
import { getCameraDebug } from './scene/cameraApi'
import { useCameraStore } from './store/cameraStore'
import { useConfigStore } from './store/configStore'
import { log, useLogStore } from './store/logStore'

// В режиме разработки сторы доступны из консоли: window.__app
if (import.meta.env.DEV) {
  Object.assign(window, { __app: { useCameraStore, useConfigStore, useLogStore, getCameraDebug } })
}

log('session_start')
log('step_enter', { source: 'start' })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
