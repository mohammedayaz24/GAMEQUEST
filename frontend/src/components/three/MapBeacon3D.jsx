import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';

function SpinningDestinationCrystal({ closeToGoal }) {
  const meshRef = useRef();

  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * (closeToGoal ? 1.8 : 0.75);
    }
  });

  return (
    <Float speed={2.5} floatIntensity={0.45}>
      <mesh ref={meshRef}>
        <octahedronGeometry args={[0.9, 0]} />
        <meshStandardMaterial
          color={closeToGoal ? '#10B981' : '#F59E0B'}
          emissive={closeToGoal ? '#059669' : '#D97706'}
          emissiveIntensity={0.5}
          metalness={0.65}
          roughness={0.2}
        />
      </mesh>
    </Float>
  );
}

export default function MapBeacon3D({ remainingMeters }) {
  const closeToGoal = typeof remainingMeters === 'number' && remainingMeters <= 300;

  return (
    <div className="h-24 w-24 rounded-2xl border border-white/15 bg-[#0B0F17]/85 backdrop-blur-md overflow-hidden shadow-xl relative">
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0.3, 3], fov: 42 }} gl={{ alpha: true, powerPreference: 'low-power' }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[3, 4, 3]} intensity={1.3} color="#FDE68A" />
        <Suspense fallback={null}>
          <SpinningDestinationCrystal closeToGoal={closeToGoal} />
        </Suspense>
      </Canvas>
      <span className="pointer-events-none absolute bottom-1 inset-x-0 text-center text-[9px] font-bold uppercase tracking-wider text-amber-300">
        Park Beacon
      </span>
    </div>
  );
}
