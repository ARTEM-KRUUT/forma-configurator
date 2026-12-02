import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls, type CameraControlsImpl } from '@react-three/drei'
import { useCameraStore } from '../store/cameraStore'
import { log } from '../store/logStore'
import {
  attachControls,
  FOV,
  FOV_INSIDE,
  readPose,   setAspect,
  setGestureHandler,
  type CameraPose,
} from './cameraApi'
import type { PerspectiveCamera } from 'three'

/** Связывает camera-controls со стором: лимиты режимов, размер окна, положение для миникарты. */
export function CameraRig() {
  const ref = useRef<CameraControlsImpl>(null)
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const last = useRef<CameraPose | null>(null)

  useEffect(() => {
    setAspect(width / Math.max(height, 1))
    useCameraStore.getState().refit()
  }, [width, height])

  useEffect(() => {
    const detach = attachControls(ref.current)
    setGestureHandler((kind) => log('camera_gesture', { kind }))
    useCameraStore.getState().init()
    return detach
  }, [])

  useFrame((state, dt) => {
    // изнутри нужен широкий угол, иначе видно только кусок стены
    const camera = state.camera as PerspectiveCamera
    const fov = useCameraStore.getState().mode === 'inside' ? FOV_INSIDE : FOV
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 5)
      camera.updateProjectionMatrix()
    }

    const pose = readPose()
    if (!pose) return
    const prev = last.current
    const changed =
      !prev ||
      Math.abs(prev.x - pose.x) > 0.02 ||
      Math.abs(prev.z - pose.z) > 0.02 ||
      Math.abs(prev.dx - pose.dx) > 0.01 ||
      Math.abs(prev.dz - pose.dz) > 0.01 ||
      Math.abs(prev.tx - pose.tx) > 0.02 ||
      Math.abs(prev.tz - pose.tz) > 0.02
    if (changed) {
      last.current = pose
      useCameraStore.getState().setPose(pose)
    }
  })

  return <CameraControls ref={ref} makeDefault />
}
