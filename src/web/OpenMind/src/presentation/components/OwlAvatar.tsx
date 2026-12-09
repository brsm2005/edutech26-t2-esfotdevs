import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, useAnimations, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { AvatarState } from '@domain/entities/AssistantAvatar'

type OwlClipName = 'Idle' | 'Hablar_Normal' | 'Escuchar' | 'Dormir'

const STATE_TO_CLIP: Record<AvatarState, OwlClipName> = {
  idle: 'Idle',
  listening: 'Escuchar',
  speaking: 'Hablar_Normal',
  sleeping: 'Dormir',
}

const MODEL_URL = '/models/cabeza_animada.glb'

interface OwlModelProps {
  clip: OwlClipName
  speed: number
  followCursor: boolean
}

function OwlModel({ clip, speed, followCursor }: OwlModelProps) {
  const animGroup = useRef<THREE.Group>(null)
  const lookGroup = useRef<THREE.Group>(null)
  const { scene, animations } = useGLTF(MODEL_URL)
  const { actions } = useAnimations(animations, animGroup)

  useEffect(() => {
    for (const name of ['Eyelid_Sleep_L', 'Eyelid_Sleep_R', 'Sleep_Bubble_Mesh']) {
      const obj = scene.getObjectByName(name)
      if (obj) obj.scale.set(1, 1, 1)
    }
  }, [scene])

  useEffect(() => {
    const next = actions[clip]
    if (!next) return

    for (const [name, action] of Object.entries(actions)) {
      if (name !== clip && action) {
        action.fadeOut(0.22)
      }
    }

    next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(0.22).play()
  }, [clip, actions, speed])

  useFrame((rootState, delta) => {
    if (!lookGroup.current) return
    const activeFollow = followCursor && clip !== 'Dormir' && clip !== 'Escuchar'
    const targetY = activeFollow ? rootState.pointer.x * 0.25 : 0
    const targetX = activeFollow ? -rootState.pointer.y * 0.14 : 0
    const k = Math.min(1, delta * 5)
    lookGroup.current.rotation.y = THREE.MathUtils.lerp(lookGroup.current.rotation.y, targetY, k)
    lookGroup.current.rotation.x = THREE.MathUtils.lerp(lookGroup.current.rotation.x, targetX, k)
  })

  const pos: [number, number, number] = clip === 'Dormir' ? [-0.32, -1.05, 0] : [0, -0.88, 0]

  return (
    <group ref={lookGroup} position={pos}>
      <group ref={animGroup}>
        <primitive object={scene} />
      </group>
    </group>
  )
}

useGLTF.preload(MODEL_URL)

export interface OwlAvatarProps {
  state: AvatarState
  speed?: number
  followCursor?: boolean
  allowOrbit?: boolean
  className?: string
}

export default function OwlAvatar({
  state,
  speed = 1,
  followCursor = true,
  allowOrbit = false,
  className,
}: OwlAvatarProps) {
  const clip = STATE_TO_CLIP[state]

  return (
    <div className={className} style={{ width: '100%', height: '100%' }}>
      <Canvas
        dpr={[1, 2]}
        gl={{
          alpha: true,
          antialias: true,
          toneMapping: THREE.NoToneMapping,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        camera={{ position: [0, 0.05, 7.5], fov: 36 }}
      >
        <Suspense fallback={null}>
          <OwlModel clip={clip} speed={speed} followCursor={followCursor} />
        </Suspense>
        {allowOrbit && (
          <OrbitControls enablePan={false} minDistance={2.6} maxDistance={6.5} target={[0, 0.05, 0]} />
        )}
      </Canvas>
    </div>
  )
}
