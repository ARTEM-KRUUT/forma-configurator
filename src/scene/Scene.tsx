import { Canvas } from '@react-three/fiber'
import { Apartment } from './Apartment'
import { FOV } from './cameraApi'
import { CameraRig } from './CameraRig'

export function Scene() {
  return (
    <Canvas
      flat
      shadows
      dpr={[1, 2]}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [12, 12, 14] }}
      // жесты на сцене не должны прокручивать страницу
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#edece7']} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={['#ffffff', '#d5d1c8', 0.8]} />
      <directionalLight
        castShadow
        position={[9, 15, 11]}
        intensity={1.15}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      <directionalLight position={[-8, 9, -7]} intensity={0.38} color="#eef2f6" />
      <Apartment />
      <CameraRig />
    </Canvas>
  )
}
