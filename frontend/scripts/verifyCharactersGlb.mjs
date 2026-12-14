import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneHierarchy } from 'three/examples/jsm/utils/SkeletonUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MODELS_DIR = path.resolve(__dirname, '../public/models/characters');

const EXPECTED_IDS = [
  'ninja',
  'astronaut',
  'warrior',
  'explorer',
  'robot',
  'hacker',
  'pirate',
  'detective',
  'alien',
  'superhero',
  'gamer',
  'adventurer',
];

async function run() {
  const loader = new GLTFLoader();
  const parsedCache = new Map();
  const signatures = new Set();

  for (const id of EXPECTED_IDS) {
    const filePath = path.join(MODELS_DIR, `${id}.glb`);
    assert(fs.existsSync(filePath), `Missing GLB file: ${filePath}`);
    const buf = fs.readFileSync(filePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

    const gltf = await new Promise((resolve, reject) => {
      loader.parse(ab, '', resolve, reject);
    });

    const clipNames = gltf.animations.map((a) => a.name);
    assert(clipNames.includes('Idle'), `${id} missing Idle clip`);
    assert(clipNames.includes('Walk'), `${id} missing Walk clip`);
    assert(clipNames.includes('Run'), `${id} missing Run clip`);

    const nodeNames = [];
    gltf.scene.traverse((obj) => {
      if (obj.name) nodeNames.push(obj.name);
    });
    signatures.add(`${nodeNames.join('|')}:${buf.length}`);
    parsedCache.set(id, gltf);
  }

  assert.strictEqual(signatures.size, 12, 'All 12 characters must have distinct models');
  console.log('12_GLB_MODELS_OK: 12 distinct models with Idle, Walk, Run clips');

  // Simulate 25 concurrent player clones reusing the 12 cached GLB models
  const instances = [];
  for (let i = 0; i < 25; i += 1) {
    const charId = EXPECTED_IDS[i % EXPECTED_IDS.length];
    const cached = parsedCache.get(charId);
    const cloned = cloneHierarchy(cached.scene);
    const mixer = new THREE.AnimationMixer(cloned);
    const actions = {};
    cached.animations.forEach((clip) => {
      actions[clip.name] = mixer.clipAction(clip);
    });

    actions.Idle.play();
    mixer.update(0.016);
    actions.Walk.reset().play();
    actions.Idle.crossFadeTo(actions.Walk, 0.25, true);
    mixer.update(0.15);
    actions.Run.reset().play();
    actions.Walk.crossFadeTo(actions.Run, 0.25, true);
    mixer.update(0.15);
    actions.Idle.reset().play();
    actions.Run.crossFadeTo(actions.Idle, 0.25, true);
    mixer.update(0.25);

    instances.push({ cloned, mixer });
  }
  assert.strictEqual(instances.length, 25);

  instances.forEach(({ cloned, mixer }) => {
    mixer.stopAllAction();
    mixer.uncacheRoot(cloned);
  });
  console.log('25_CLONE_ANIM_TRANSITIONS_OK: 25 instances cross-faded & disposed cleanly');
}

run().catch((err) => {
  console.error('VERIFY_GLB_FAILED:', err);
  process.exit(1);
});
