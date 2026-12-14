import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  crossFadeAnimation,
  disposeCharacterInstance,
  instantiateCharacter,
} from '../../three/characterModelCache';
import { getCharacterModelConfig } from '../../data/characterModels';

function shortestAngleDiff(fromAngle, toAngle) {
  let diff = ((toAngle - fromAngle + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function resolveTargetClip(animationState, movementState) {
  if (animationState === 'Run' || movementState === 'running') return 'Run';
  if (animationState === 'Walk' || movementState === 'walking') return 'Walk';
  return 'Idle';
}

/**
 * Reusable R3F 3D player avatar supporting all 12 GLB characters, smooth Idle/Walk/Run
 * animation cross-fading, interpolated movement, and heading rotation.
 */
export default function PlayerAvatar3D({
  playerId,
  characterId,
  position = [0, 0, 0],
  heading = 0,
  movementState = 'idle',
  animationState = 'Idle',
  displayName = '',
  scale = 1,
  showLabel = false,
}) {
  const groupRef = useRef();
  const instanceRef = useRef(null);
  const [loadedRoot, setLoadedRoot] = useState(null);
  const targetPos = useRef(new THREE.Vector3(...position));
  const targetClip = resolveTargetClip(animationState, movementState);
  const modelConfig = getCharacterModelConfig(characterId);

  useEffect(() => {
    targetPos.current.set(position[0], position[1], position[2]);
  }, [position]);

  useEffect(() => {
    let cancelled = false;
    setLoadedRoot(null);

    instantiateCharacter(characterId, targetClip)
      .then((inst) => {
        if (cancelled) {
          disposeCharacterInstance(inst);
          return;
        }
        if (instanceRef.current) {
          disposeCharacterInstance(instanceRef.current);
        }
        instanceRef.current = inst;
        setLoadedRoot(inst.root);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (instanceRef.current) {
        disposeCharacterInstance(instanceRef.current);
        instanceRef.current = null;
      }
    };
  }, [characterId]);

  useEffect(() => {
    if (instanceRef.current) {
      crossFadeAnimation(instanceRef.current, targetClip, 0.25);
    }
  }, [targetClip]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (instanceRef.current?.mixer) {
      instanceRef.current.mixer.update(dt);
    }
    if (groupRef.current) {
      groupRef.current.position.lerp(targetPos.current, Math.min(1, dt * 6));
      const diff = shortestAngleDiff(groupRef.current.rotation.y, heading);
      groupRef.current.rotation.y += diff * Math.min(1, dt * 8);
    }
  });

  return (
    <group ref={groupRef} scale={scale} name={`player-avatar-${playerId || characterId}`}>
      {/* Ground aura disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.38, 0.52, 28]} />
        <meshBasicMaterial
          color={modelConfig.accentColor}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
        />
      </mesh>

      {loadedRoot && <primitive object={loadedRoot} />}

      {showLabel && displayName && (
        <Html position={[0, 2.05, 0]} center distanceFactor={8}>
          <div className="pointer-events-none rounded-lg border border-white/20 bg-[#0B0F17]/90 px-2 py-0.5 text-[11px] font-bold text-white whitespace-nowrap shadow">
            {displayName}
          </div>
        </Html>
      )}
    </group>
  );
}
