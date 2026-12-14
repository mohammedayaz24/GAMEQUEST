import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';

function ProceduralVehicleMesh({ vehicleType }) {
  const groupRef = useRef();

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.85;
    }
  });

  const bodyColor =
    vehicleType === 'bike'
      ? '#38BDF8'
      : vehicleType === 'car_van'
      ? '#F59E0B'
      : vehicleType === 'bus'
      ? '#10B981'
      : '#A855F7';

  const bodyArgs =
    vehicleType === 'bike'
      ? [0.45, 0.45, 1.35]
      : vehicleType === 'car_van'
      ? [0.95, 0.65, 1.65]
      : vehicleType === 'bus'
      ? [1.0, 0.85, 2.25]
      : [1.1, 0.9, 2.5];

  return (
    <Float speed={2} floatIntensity={0.3}>
      <group ref={groupRef}>
        {/* Main chassis */}
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={bodyArgs} />
          <meshStandardMaterial color={bodyColor} metalness={0.55} roughness={0.28} />
        </mesh>

        {/* Cabin / Windshield */}
        <mesh position={[0, 0.62, 0.15]}>
          <boxGeometry args={[bodyArgs[0] * 0.82, 0.36, bodyArgs[2] * 0.55]} />
          <meshStandardMaterial color="#E2E8F0" metalness={0.7} roughness={0.15} />
        </mesh>

        {/* Wheels */}
        {[-0.45, 0.45].map((wx, xi) =>
          [-0.55, 0.55].map((wz, zi) => (
            <mesh
              key={`${xi}-${zi}`}
              position={[vehicleType === 'bike' ? 0 : wx, -0.18, wz]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.2, 0.2, 0.16, 16]} />
              <meshStandardMaterial color="#0F172A" roughness={0.8} />
            </mesh>
          ))
        )}
      </group>
    </Float>
  );
}

export default function Vehicle3DPreview({ vehicleType = 'car_van' }) {
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion) return null;

  return (
    <div className="h-24 w-28 shrink-0 rounded-xl border border-white/10 bg-black/35 overflow-hidden">
      <Canvas dpr={[1, 1.5]} camera={{ position: [2.2, 1.5, 2.5], fov: 40 }} gl={{ alpha: true }}>
        <ambientLight intensity={0.75} />
        <directionalLight position={[3, 5, 3]} intensity={1.35} />
        <Suspense fallback={null}>
          <ProceduralVehicleMesh vehicleType={vehicleType} />
        </Suspense>
      </Canvas>
    </div>
  );
}
