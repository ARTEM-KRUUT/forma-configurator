import { useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Apartment } from './Apartment'
import { FOV } from './cameraApi'
import { CameraRig } from './CameraRig'
import { registerSnapshotProvider } from './snapshotApi'

function PbrEnvironment() {
  const { gl, scene } = useThree()

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    pmrem.compileEquirectangularShader()
    const envScene = new RoomEnvironment()
    const envRT = pmrem.fromScene(envScene, 0.04)
    const prevEnv = scene.environment
    const prevIntensity = scene.environmentIntensity

    scene.environment = envRT.texture
    scene.environmentIntensity = 0.55

    return () => {
      if (scene.environment === envRT.texture) {
        scene.environment = prevEnv
        scene.environmentIntensity = prevIntensity
      }
      envRT.dispose()
      envScene.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])

  return null
}

function SnapshotBridge() {
  const { gl, scene, camera } = useThree()

  useEffect(() => {
    return registerSnapshotProvider(() => {
      gl.render(scene, camera)
      return gl.domElement.toDataURL('image/png')
    })
  }, [gl, scene, camera])

  return null
}

export function Scene() {
  return (
    <Canvas
      shadows="soft"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        preserveDrawingBuffer: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [12, 12, 14] }}
      // жесты на сцене не должны прокручивать страницу
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#edece7']} />
      <PbrEnvironment />
      <SnapshotBridge />

      <ambientLight intensity={0.22} />
      <hemisphereLight args={['#fffaf2', '#cbc5b9', 0.58]} />
      <directionalLight
        castShadow
        position={[9, 15, 11]}
        intensity={1.45}
        color="#fff2dc"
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
      <directionalLight position={[-8, 9, -7]} intensity={0.42} color="#e5eef8" />

      <Apartment />
      <CameraRig />
    </Canvas>
  )
}
