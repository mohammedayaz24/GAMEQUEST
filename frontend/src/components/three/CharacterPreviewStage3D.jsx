import { Component, Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import PlayerAvatar3D from './PlayerAvatar3D';
import CharacterAvatar from '../game/CharacterAvatar';

class PreviewErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export default function CharacterPreviewStage3D({
  character,
  initialAnimation = 'Idle',
  heightClass = 'h-64',
}) {
  const [anim, setAnim] = useState(initialAnimation);

  const fallback = (
    <div className={`${heightClass} rounded-2xl border border-white/10 bg-black/30 flex items-center justify-center`}>
      <CharacterAvatar character={character} size="lg" selected />
    </div>
  );

  return (
    <div className="space-y-2.5">
      <PreviewErrorBoundary fallback={fallback}>
        <div
          className={`relative ${heightClass} w-full rounded-2xl border border-white/10 bg-gradient-to-b from-[#162033] to-[#0b101b] overflow-hidden`}
        >
          <Canvas dpr={[1, 1.5]} camera={{ position: [0, 1.35, 3.1], fov: 40 }}>
            <ambientLight intensity={0.85} />
            <directionalLight position={[3, 5, 4]} intensity={1.45} color="#FEF3C7" />
            <pointLight position={[-3, 2, -2]} intensity={0.75} color={character.primaryColor} />

            <Suspense fallback={null}>
              <PlayerAvatar3D
                playerId="preview"
                characterId={character.id}
                position={[0, -0.78, 0]}
                heading={0.2}
                animationState={anim}
                movementState={anim === 'Walk' ? 'walking' : anim === 'Run' ? 'running' : 'idle'}
              />
            </Suspense>

            <OrbitControls
              enableZoom={false}
              enablePan={false}
              minPolarAngle={Math.PI / 4}
              maxPolarAngle={Math.PI / 1.85}
            />
          </Canvas>

          <span className="pointer-events-none absolute top-2.5 left-3 rounded-lg border border-white/10 bg-[#0B0F17]/80 px-2 py-0.5 text-[10px] font-mono text-amber-300">
            ID: {character.id}
          </span>
          <span className="pointer-events-none absolute bottom-2.5 right-3 rounded-lg border border-white/10 bg-[#0B0F17]/80 px-2 py-0.5 text-[10px] text-slate-300">
            Drag to rotate 3D model
          </span>
        </div>
      </PreviewErrorBoundary>

      <div className="grid grid-cols-3 gap-1.5">
        {['Idle', 'Walk', 'Run'].map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setAnim(mode)}
            className={`rounded-xl border py-1.5 text-xs font-semibold transition ${
              anim === mode
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>
    </div>
  );
}
