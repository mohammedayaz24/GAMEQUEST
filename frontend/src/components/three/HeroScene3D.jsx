import { Component, Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, Sparkles } from '@react-three/drei';
import { Compass } from 'lucide-react';

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function QuestBeaconMesh() {
  const coreRef = useRef();
  const ringRef = useRef();
  const ringTwoRef = useRef();

  useFrame((_, delta) => {
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.55;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z += delta * 0.35;
      ringRef.current.rotation.x += delta * 0.15;
    }
    if (ringTwoRef.current) {
      ringTwoRef.current.rotation.y -= delta * 0.4;
    }
  });

  return (
    <group>
      <Float speed={2} rotationIntensity={0.35} floatIntensity={0.7}>
        {/* Golden Quest Core Crystal */}
        <mesh ref={coreRef} castShadow>
          <octahedronGeometry args={[1.05, 0]} />
          <meshStandardMaterial
            color="#F59E0B"
            emissive="#D97706"
            emissiveIntensity={0.35}
            roughness={0.22}
            metalness={0.75}
          />
        </mesh>

        {/* Inner Core Accent */}
        <mesh scale={0.62}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0284C7"
            emissiveIntensity={0.45}
            wireframe
          />
        </mesh>
      </Float>

      {/* Orbital Telemetry Rings */}
      <mesh ref={ringRef} rotation={[Math.PI / 3, 0.2, 0]}>
        <torusGeometry args={[1.75, 0.035, 16, 64]} />
        <meshStandardMaterial color="#38BDF8" emissive="#0EA5E9" emissiveIntensity={0.4} />
      </mesh>

      <mesh ref={ringTwoRef} rotation={[-Math.PI / 3, -0.3, 0]}>
        <torusGeometry args={[2.15, 0.025, 16, 64]} />
        <meshStandardMaterial color="#10B981" emissive="#059669" emissiveIntensity={0.35} />
      </mesh>

      {/* Orbiting Squad Nodes */}
      {[
        { pos: [1.75, 0.4, 0.4], color: '#F59E0B' },
        { pos: [-1.5, -0.5, 0.9], color: '#38BDF8' },
        { pos: [0.4, 1.3, -1.2], color: '#10B981' },
      ].map((node, idx) => (
        <Float key={idx} speed={2.5 + idx * 0.4} floatIntensity={0.5}>
          <mesh position={node.pos}>
            <sphereGeometry args={[0.14, 16, 16]} />
            <meshStandardMaterial
              color={node.color}
              emissive={node.color}
              emissiveIntensity={0.6}
            />
          </mesh>
        </Float>
      ))}
    </group>
  );
}

function StaticFallbackCard() {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-amber-500/10 via-[#121826] to-sky-500/10 p-6 text-center">
      <div className="h-20 w-20 rounded-2xl border border-amber-400/30 bg-amber-500/15 flex items-center justify-center text-amber-400 mb-3 shadow-lg">
        <Compass className="h-10 w-10" />
      </div>
      <p className="font-display text-sm font-bold text-white">Periyar Park Beacon</p>
      <p className="text-xs text-slate-400 mt-1">12.91765° N, 79.12886° E</p>
    </div>
  );
}

export default function HeroScene3D() {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    return <StaticFallbackCard />;
  }

  return (
    <WebGLErrorBoundary fallback={<StaticFallbackCard />}>
      <div className="relative h-[280px] sm:h-[340px] w-full rounded-2xl border border-white/10 bg-[#0d1320]/80 overflow-hidden shadow-2xl">
        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0.6, 5.2], fov: 45 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        >
          <ambientLight intensity={0.65} />
          <directionalLight position={[4, 6, 4]} intensity={1.4} color="#FDE68A" />
          <pointLight position={[-4, -2, 3]} intensity={0.9} color="#38BDF8" />
          <Suspense fallback={null}>
            <QuestBeaconMesh />
            <Sparkles count={28} scale={5.5} size={2.2} speed={0.35} color="#FBBF24" />
          </Suspense>
          <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.6} />
        </Canvas>

        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0F17]/75 backdrop-blur-md px-3 py-2 text-[11px] text-slate-300">
          <span className="font-semibold text-amber-300">3D Waypoint Beacon</span>
          <span className="text-slate-400">Drag to rotate · Periyar Park</span>
        </div>
      </div>
    </WebGLErrorBoundary>
  );
}
