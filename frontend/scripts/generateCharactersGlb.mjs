import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from 'three';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, '../public/models/characters');

function hexToRgbLinear(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

class GlbBuilder {
  constructor() {
    this.nodes = [];
    this.meshes = [];
    this.materials = [];
    this.materialCache = new Map();
    this.accessors = [];
    this.bufferViews = [];
    this.animations = [];
    this.chunks = [];
    this.byteLength = 0;
  }

  _appendBytes(typedArray) {
    const raw = Buffer.from(
      typedArray.buffer,
      typedArray.byteOffset,
      typedArray.byteLength
    );
    const pad = (4 - (raw.length % 4)) % 4;
    const padded = pad > 0 ? Buffer.concat([raw, Buffer.alloc(pad)]) : raw;
    const byteOffset = this.byteLength;
    this.chunks.push(padded);
    this.byteLength += padded.length;
    return { byteOffset, rawLength: raw.length };
  }

  _addBufferView(typedArray, target) {
    const { byteOffset, rawLength } = this._appendBytes(typedArray);
    const viewIndex = this.bufferViews.length;
    const view = { buffer: 0, byteOffset, byteLength: rawLength };
    if (target) view.target = target;
    this.bufferViews.push(view);
    return viewIndex;
  }

  _addAccessor({ bufferView, componentType, count, type, min, max }) {
    const idx = this.accessors.length;
    const acc = { bufferView, componentType, count, type };
    if (min) acc.min = min;
    if (max) acc.max = max;
    this.accessors.push(acc);
    return idx;
  }

  addMaterial({ color = '#ffffff', emissive = null, metalness = 0.2, roughness = 0.65 }) {
    const key = `${color}|${emissive || ''}|${metalness}|${roughness}`;
    if (this.materialCache.has(key)) return this.materialCache.get(key);

    const [r, g, b] = hexToRgbLinear(color);
    const mat = {
      pbrMetallicRoughness: {
        baseColorFactor: [r, g, b, 1],
        metallicFactor: metalness,
        roughnessFactor: roughness,
      },
    };
    if (emissive) {
      mat.emissiveFactor = hexToRgbLinear(emissive);
    }

    const idx = this.materials.length;
    this.materials.push(mat);
    this.materialCache.set(key, idx);
    return idx;
  }

  createPrimitiveMesh(geometry, materialOpts) {
    const geo = geometry.index ? geometry : geometry;
    const posAttr = geo.getAttribute('position');
    const normAttr = geo.getAttribute('normal');

    const posArray = new Float32Array(posAttr.array);
    const normArray = new Float32Array(normAttr.array);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posArray.length; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        if (posArray[i + k] < min[k]) min[k] = posArray[i + k];
        if (posArray[i + k] > max[k]) max[k] = posArray[i + k];
      }
    }

    const posView = this._addBufferView(posArray, 34962); // ARRAY_BUFFER
    const normView = this._addBufferView(normArray, 34962);

    const posAcc = this._addAccessor({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: posAttr.count,
      type: 'VEC3',
      min,
      max,
    });
    const normAcc = this._addAccessor({
      bufferView: normView,
      componentType: 5126,
      count: normAttr.count,
      type: 'VEC3',
    });

    const primitive = {
      attributes: { POSITION: posAcc, NORMAL: normAcc },
      material: this.addMaterial(materialOpts),
    };

    if (geo.index) {
      const idxArray = new Uint16Array(geo.index.array);
      const idxView = this._addBufferView(idxArray, 34963); // ELEMENT_ARRAY_BUFFER
      primitive.indices = this._addAccessor({
        bufferView: idxView,
        componentType: 5123, // UNSIGNED_SHORT
        count: idxArray.length,
        type: 'SCALAR',
      });
    }

    const meshIdx = this.meshes.length;
    this.meshes.push({ primitives: [primitive] });
    geometry.dispose();
    return meshIdx;
  }

  addNode({ name, translation, rotation, scale, mesh, children }) {
    const idx = this.nodes.length;
    const node = { name };
    if (translation) node.translation = translation;
    if (rotation) node.rotation = rotation;
    if (scale) node.scale = scale;
    if (mesh !== undefined) node.mesh = mesh;
    if (children && children.length) node.children = children;
    this.nodes.push(node);
    return idx;
  }

  attachChild(parentIdx, childIdx) {
    if (!this.nodes[parentIdx].children) {
      this.nodes[parentIdx].children = [];
    }
    this.nodes[parentIdx].children.push(childIdx);
  }

  addAnimation(name, tracks) {
    const samplers = [];
    const channels = [];

    for (const track of tracks) {
      const timeArr = new Float32Array(track.times);
      const valArr = new Float32Array(track.values);

      const timeView = this._addBufferView(timeArr);
      const valView = this._addBufferView(valArr);

      const inputAcc = this._addAccessor({
        bufferView: timeView,
        componentType: 5126,
        count: timeArr.length,
        type: 'SCALAR',
        min: [timeArr[0]],
        max: [timeArr[timeArr.length - 1]],
      });

      const outputAcc = this._addAccessor({
        bufferView: valView,
        componentType: 5126,
        count: track.path === 'rotation' ? valArr.length / 4 : valArr.length / 3,
        type: track.path === 'rotation' ? 'VEC4' : 'VEC3',
      });

      const samplerIdx = samplers.length;
      samplers.push({
        input: inputAcc,
        output: outputAcc,
        interpolation: 'LINEAR',
      });

      channels.push({
        sampler: samplerIdx,
        target: {
          node: track.node,
          path: track.path,
        },
      });
    }

    this.animations.push({ name, samplers, channels });
  }

  toGlbBuffer(rootNodeIdx) {
    const gltf = {
      asset: { version: '2.0', generator: 'CHIPS-QUEST-AvatarGen' },
      scene: 0,
      scenes: [{ nodes: [rootNodeIdx] }],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{ byteLength: this.byteLength }],
      animations: this.animations,
    };

    const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
    const jsonChunkData =
      jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.from(' '.repeat(jsonPad), 'utf8')]) : jsonRaw;

    const binChunkData = Buffer.concat(this.chunks);
    const totalLength = 12 + 8 + jsonChunkData.length + 8 + binChunkData.length;

    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); // "glTF"
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(totalLength, 8);

    const jsonHeader = Buffer.alloc(8);
    jsonHeader.writeUInt32LE(jsonChunkData.length, 0);
    jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(binChunkData.length, 0);
    binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

    return Buffer.concat([header, jsonHeader, jsonChunkData, binHeader, binChunkData]);
  }
}

function quatTuple(rx = 0, ry = 0, rz = 0) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

function buildRigAnimations(builder, rig) {
  // 1. Idle Clip (2.0s loop)
  builder.addAnimation('Idle', [
    {
      node: rig.pelvis,
      path: 'translation',
      times: [0, 1.0, 2.0],
      values: [0, 0.72, 0, 0, 0.75, 0, 0, 0.72, 0],
    },
    {
      node: rig.torso,
      path: 'rotation',
      times: [0, 1.0, 2.0],
      values: [...quatTuple(0, -0.05, 0), ...quatTuple(0.03, 0.05, 0), ...quatTuple(0, -0.05, 0)],
    },
    {
      node: rig.leftArm,
      path: 'rotation',
      times: [0, 1.0, 2.0],
      values: [...quatTuple(0.06, 0, 0.08), ...quatTuple(-0.06, 0, 0.12), ...quatTuple(0.06, 0, 0.08)],
    },
    {
      node: rig.rightArm,
      path: 'rotation',
      times: [0, 1.0, 2.0],
      values: [...quatTuple(-0.06, 0, -0.08), ...quatTuple(0.06, 0, -0.12), ...quatTuple(-0.06, 0, -0.08)],
    },
    {
      node: rig.leftLeg,
      path: 'rotation',
      times: [0, 2.0],
      values: [...quatTuple(0, 0, 0), ...quatTuple(0, 0, 0)],
    },
    {
      node: rig.rightLeg,
      path: 'rotation',
      times: [0, 2.0],
      values: [...quatTuple(0, 0, 0), ...quatTuple(0, 0, 0)],
    },
  ]);

  // 2. Walk Clip (0.8s loop — crisp alternating leg & opposite arm stride)
  const walkTimes = [0, 0.2, 0.4, 0.6, 0.8];
  builder.addAnimation('Walk', [
    {
      node: rig.pelvis,
      path: 'translation',
      times: walkTimes,
      values: [0, 0.72, 0, 0, 0.77, 0, 0, 0.72, 0, 0, 0.77, 0, 0, 0.72, 0],
    },
    {
      node: rig.torso,
      path: 'rotation',
      times: walkTimes,
      values: [
        ...quatTuple(0.06, 0.08, 0),
        ...quatTuple(0.05, 0, 0),
        ...quatTuple(0.06, -0.08, 0),
        ...quatTuple(0.05, 0, 0),
        ...quatTuple(0.06, 0.08, 0),
      ],
    },
    {
      node: rig.leftLeg,
      path: 'rotation',
      times: walkTimes,
      values: [
        ...quatTuple(0.55, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(-0.55, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(0.55, 0, 0),
      ],
    },
    {
      node: rig.rightLeg,
      path: 'rotation',
      times: walkTimes,
      values: [
        ...quatTuple(-0.55, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(0.55, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(-0.55, 0, 0),
      ],
    },
    {
      node: rig.leftArm,
      path: 'rotation',
      times: walkTimes,
      values: [
        ...quatTuple(-0.48, 0, 0.08),
        ...quatTuple(0, 0, 0.08),
        ...quatTuple(0.48, 0, 0.08),
        ...quatTuple(0, 0, 0.08),
        ...quatTuple(-0.48, 0, 0.08),
      ],
    },
    {
      node: rig.rightArm,
      path: 'rotation',
      times: walkTimes,
      values: [
        ...quatTuple(0.48, 0, -0.08),
        ...quatTuple(0, 0, -0.08),
        ...quatTuple(-0.48, 0, -0.08),
        ...quatTuple(0, 0, -0.08),
        ...quatTuple(0.48, 0, -0.08),
      ],
    },
  ]);

  // 3. Run Clip (0.5s loop — deeper stride & forward lean)
  const runTimes = [0, 0.125, 0.25, 0.375, 0.5];
  builder.addAnimation('Run', [
    {
      node: rig.pelvis,
      path: 'translation',
      times: runTimes,
      values: [0, 0.70, 0, 0, 0.79, 0, 0, 0.70, 0, 0, 0.79, 0, 0, 0.70, 0],
    },
    {
      node: rig.torso,
      path: 'rotation',
      times: runTimes,
      values: [
        ...quatTuple(0.18, 0.12, 0),
        ...quatTuple(0.16, 0, 0),
        ...quatTuple(0.18, -0.12, 0),
        ...quatTuple(0.16, 0, 0),
        ...quatTuple(0.18, 0.12, 0),
      ],
    },
    {
      node: rig.leftLeg,
      path: 'rotation',
      times: runTimes,
      values: [
        ...quatTuple(0.85, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(-0.85, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(0.85, 0, 0),
      ],
    },
    {
      node: rig.rightLeg,
      path: 'rotation',
      times: runTimes,
      values: [
        ...quatTuple(-0.85, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(0.85, 0, 0),
        ...quatTuple(0, 0, 0),
        ...quatTuple(-0.85, 0, 0),
      ],
    },
    {
      node: rig.leftArm,
      path: 'rotation',
      times: runTimes,
      values: [
        ...quatTuple(-0.82, 0, 0.1),
        ...quatTuple(0, 0, 0.1),
        ...quatTuple(0.82, 0, 0.1),
        ...quatTuple(0, 0, 0.1),
        ...quatTuple(-0.82, 0, 0.1),
      ],
    },
    {
      node: rig.rightArm,
      path: 'rotation',
      times: runTimes,
      values: [
        ...quatTuple(0.82, 0, -0.1),
        ...quatTuple(0, 0, -0.1),
        ...quatTuple(-0.82, 0, -0.1),
        ...quatTuple(0, 0, -0.1),
        ...quatTuple(0.82, 0, -0.1),
      ],
    },
  ]);
}

const CHARACTER_SPECS = [
  {
    id: 'ninja',
    skin: '#FDBA74',
    torsoColor: '#1E1B4B',
    pantsColor: '#0F172A',
    accent: '#6366F1',
    emissive: '#312E81',
    gear: 'ninja',
  },
  {
    id: 'astronaut',
    skin: '#FDE68A',
    torsoColor: '#F8FAFC',
    pantsColor: '#E2E8F0',
    accent: '#38BDF8',
    emissive: '#0284C7',
    gear: 'astronaut',
  },
  {
    id: 'warrior',
    skin: '#FDBA74',
    torsoColor: '#991B1B',
    pantsColor: '#450A0A',
    accent: '#FBBF24',
    emissive: '#7C2D12',
    gear: 'warrior',
  },
  {
    id: 'explorer',
    skin: '#FDBA74',
    torsoColor: '#065F46',
    pantsColor: '#92400E',
    accent: '#10B981',
    emissive: '#064E3B',
    gear: 'explorer',
  },
  {
    id: 'robot',
    skin: '#0891B2',
    torsoColor: '#0E7490',
    pantsColor: '#164E63',
    accent: '#67E8F9',
    emissive: '#06B6D4',
    gear: 'robot',
  },
  {
    id: 'hacker',
    skin: '#FDE68A',
    torsoColor: '#111827',
    pantsColor: '#030712',
    accent: '#22C55E',
    emissive: '#15803D',
    gear: 'hacker',
  },
  {
    id: 'pirate',
    skin: '#FDBA74',
    torsoColor: '#78350F',
    pantsColor: '#1E293B',
    accent: '#F59E0B',
    emissive: '#B45309',
    gear: 'pirate',
  },
  {
    id: 'detective',
    skin: '#FED7AA',
    torsoColor: '#581C87',
    pantsColor: '#3B0764',
    accent: '#C084FC',
    emissive: '#6B21A8',
    gear: 'detective',
  },
  {
    id: 'alien',
    skin: '#84CC16',
    torsoColor: '#365314',
    pantsColor: '#1A2E05',
    accent: '#D9F99D',
    emissive: '#65A30D',
    gear: 'alien',
  },
  {
    id: 'superhero',
    skin: '#FDBA74',
    torsoColor: '#EA580C',
    pantsColor: '#9A3412',
    accent: '#FACC15',
    emissive: '#C2410C',
    gear: 'superhero',
  },
  {
    id: 'gamer',
    skin: '#FED7AA',
    torsoColor: '#9D174D',
    pantsColor: '#1F2937',
    accent: '#EC4899',
    emissive: '#BE185D',
    gear: 'gamer',
  },
  {
    id: 'adventurer',
    skin: '#FDBA74',
    torsoColor: '#CA8A04',
    pantsColor: '#713F12',
    accent: '#FEF08A',
    emissive: '#A16207',
    gear: 'adventurer',
  },
];

function addPart(builder, parentIdx, name, geometry, materialOpts, translation = [0, 0, 0], rotation = null) {
  const mesh = builder.createPrimitiveMesh(geometry, materialOpts);
  const childIdx = builder.addNode({ name, mesh, translation, rotation });
  builder.attachChild(parentIdx, childIdx);
  return childIdx;
}

function generateCharacterGlb(spec) {
  const builder = new GlbBuilder();

  const root = builder.addNode({ name: 'Root' });
  const pelvis = builder.addNode({ name: 'Pelvis', translation: [0, 0.72, 0] });
  builder.attachChild(root, pelvis);

  // Pelvis base
  addPart(builder, pelvis, 'PelvisMesh', new THREE.BoxGeometry(0.42, 0.16, 0.26), {
    color: spec.pantsColor,
    roughness: 0.7,
  });

  // Torso pivot
  const torso = builder.addNode({ name: 'Torso', translation: [0, 0.1, 0] });
  builder.attachChild(pelvis, torso);

  addPart(
    builder,
    torso,
    'TorsoMesh',
    new THREE.BoxGeometry(0.48, 0.56, 0.28),
    { color: spec.torsoColor, metalness: spec.gear === 'robot' ? 0.6 : 0.15, roughness: 0.55 },
    [0, 0.28, 0]
  );

  // Chest accent stripe / emblem
  addPart(
    builder,
    torso,
    'ChestEmblem',
    new THREE.BoxGeometry(0.24, 0.18, 0.04),
    { color: spec.accent, emissive: spec.emissive, metalness: 0.4, roughness: 0.3 },
    [0, 0.34, 0.15]
  );

  // Head pivot
  const head = builder.addNode({ name: 'Head', translation: [0, 0.62, 0] });
  builder.attachChild(torso, head);

  const headGeo =
    spec.gear === 'robot'
      ? new THREE.BoxGeometry(0.42, 0.38, 0.38)
      : spec.gear === 'alien'
      ? new THREE.SphereGeometry(0.26, 14, 12)
      : new THREE.BoxGeometry(0.38, 0.38, 0.38);

  addPart(
    builder,
    head,
    'HeadMesh',
    headGeo,
    { color: spec.skin, metalness: spec.gear === 'robot' ? 0.55 : 0.1, roughness: 0.5 },
    [0, 0.19, 0]
  );

  // Eyes (facing +Z forward)
  const eyeColor = spec.gear === 'alien' ? '#020617' : spec.gear === 'robot' ? '#67E8F9' : '#0F172A';
  const eyeEmissive = spec.gear === 'robot' ? '#06B6D4' : null;
  const eyeSize = spec.gear === 'alien' ? [0.09, 0.11, 0.04] : [0.06, 0.06, 0.03];
  addPart(builder, head, 'EyeL', new THREE.BoxGeometry(...eyeSize), { color: eyeColor, emissive: eyeEmissive }, [-0.09, 0.21, 0.19]);
  addPart(builder, head, 'EyeR', new THREE.BoxGeometry(...eyeSize), { color: eyeColor, emissive: eyeEmissive }, [0.09, 0.21, 0.19]);

  // Arms
  const leftArm = builder.addNode({ name: 'LeftArm', translation: [-0.33, 0.52, 0] });
  const rightArm = builder.addNode({ name: 'RightArm', translation: [0.33, 0.52, 0] });
  builder.attachChild(torso, leftArm);
  builder.attachChild(torso, rightArm);

  addPart(builder, leftArm, 'LeftArmMesh', new THREE.BoxGeometry(0.15, 0.50, 0.15), { color: spec.torsoColor }, [0, -0.22, 0]);
  addPart(builder, rightArm, 'RightArmMesh', new THREE.BoxGeometry(0.15, 0.50, 0.15), { color: spec.torsoColor }, [0, -0.22, 0]);
  addPart(builder, leftArm, 'LeftHand', new THREE.BoxGeometry(0.13, 0.12, 0.13), { color: spec.skin }, [0, -0.49, 0]);
  addPart(builder, rightArm, 'RightHand', new THREE.BoxGeometry(0.13, 0.12, 0.13), { color: spec.skin }, [0, -0.49, 0]);

  // Legs
  const leftLeg = builder.addNode({ name: 'LeftLeg', translation: [-0.12, -0.06, 0] });
  const rightLeg = builder.addNode({ name: 'RightLeg', translation: [0.12, -0.06, 0] });
  builder.attachChild(pelvis, leftLeg);
  builder.attachChild(pelvis, rightLeg);

  addPart(builder, leftLeg, 'LeftLegMesh', new THREE.BoxGeometry(0.17, 0.54, 0.18), { color: spec.pantsColor }, [0, -0.27, 0]);
  addPart(builder, rightLeg, 'RightLegMesh', new THREE.BoxGeometry(0.17, 0.54, 0.18), { color: spec.pantsColor }, [0, -0.27, 0]);
  addPart(builder, leftLeg, 'LeftBoot', new THREE.BoxGeometry(0.19, 0.12, 0.24), { color: spec.accent }, [0, -0.56, 0.03]);
  addPart(builder, rightLeg, 'RightBoot', new THREE.BoxGeometry(0.19, 0.12, 0.24), { color: spec.accent }, [0, -0.56, 0.03]);

  // Character-Specific 3D Gear & Silhouette Accessories
  switch (spec.gear) {
    case 'ninja':
      addPart(builder, head, 'NinjaMask', new THREE.BoxGeometry(0.41, 0.16, 0.41), { color: '#312E81' }, [0, 0.10, 0]);
      addPart(builder, head, 'Headband', new THREE.BoxGeometry(0.42, 0.08, 0.42), { color: '#6366F1', emissive: '#4F46E5' }, [0, 0.30, 0]);
      addPart(builder, head, 'HeadbandTail', new THREE.BoxGeometry(0.08, 0.22, 0.04), { color: '#6366F1' }, [0, 0.22, -0.23], quatTuple(0.4, 0, 0));
      addPart(builder, torso, 'KatanaScabbard', new THREE.BoxGeometry(0.06, 0.72, 0.06), { color: '#94A3B8', metalness: 0.8 }, [0.05, 0.35, -0.18], quatTuple(0, 0, -0.55));
      break;
    case 'astronaut':
      addPart(builder, head, 'HelmetDome', new THREE.SphereGeometry(0.28, 16, 12), { color: '#F8FAFC', roughness: 0.25 }, [0, 0.20, 0]);
      addPart(builder, head, 'Visor', new THREE.BoxGeometry(0.32, 0.18, 0.12), { color: '#F59E0B', emissive: '#D97706', metalness: 0.85, roughness: 0.15 }, [0, 0.21, 0.22]);
      addPart(builder, torso, 'Jetpack', new THREE.BoxGeometry(0.36, 0.44, 0.18), { color: '#CBD5E1', metalness: 0.5 }, [0, 0.30, -0.22]);
      addPart(builder, torso, 'ThrusterL', new THREE.CylinderGeometry(0.06, 0.08, 0.16, 10), { color: '#38BDF8', emissive: '#0284C7' }, [-0.1, 0.06, -0.22]);
      addPart(builder, torso, 'ThrusterR', new THREE.CylinderGeometry(0.06, 0.08, 0.16, 10), { color: '#38BDF8', emissive: '#0284C7' }, [0.1, 0.06, -0.22]);
      break;
    case 'warrior':
      addPart(builder, head, 'HelmBase', new THREE.BoxGeometry(0.43, 0.20, 0.43), { color: '#FBBF24', metalness: 0.75, roughness: 0.25 }, [0, 0.34, 0]);
      addPart(builder, head, 'HelmCrest', new THREE.BoxGeometry(0.10, 0.20, 0.44), { color: '#EF4444', emissive: '#991B1B' }, [0, 0.48, -0.02]);
      addPart(builder, torso, 'PauldronL', new THREE.BoxGeometry(0.22, 0.14, 0.26), { color: '#FBBF24', metalness: 0.8 }, [-0.33, 0.55, 0]);
      addPart(builder, torso, 'PauldronR', new THREE.BoxGeometry(0.22, 0.14, 0.26), { color: '#FBBF24', metalness: 0.8 }, [0.33, 0.55, 0]);
      addPart(builder, leftArm, 'Shield', new THREE.CylinderGeometry(0.22, 0.22, 0.06, 14), { color: '#DC2626', metalness: 0.5 }, [-0.10, -0.26, 0.06], quatTuple(0, 0, Math.PI / 2));
      break;
    case 'explorer':
      addPart(builder, head, 'HatBrim', new THREE.CylinderGeometry(0.36, 0.38, 0.04, 16), { color: '#B45309' }, [0, 0.38, 0]);
      addPart(builder, head, 'HatCrown', new THREE.CylinderGeometry(0.20, 0.23, 0.16, 14), { color: '#D97706' }, [0, 0.46, 0]);
      addPart(builder, torso, 'ExplorerPack', new THREE.BoxGeometry(0.38, 0.46, 0.22), { color: '#78350F' }, [0, 0.30, -0.24]);
      break;
    case 'robot':
      addPart(builder, head, 'VisorBar', new THREE.BoxGeometry(0.34, 0.10, 0.06), { color: '#67E8F9', emissive: '#22D3EE' }, [0, 0.21, 0.19]);
      addPart(builder, head, 'AntennaStem', new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), { color: '#94A3B8', metalness: 0.8 }, [0, 0.48, 0]);
      addPart(builder, head, 'AntennaTip', new THREE.SphereGeometry(0.06, 10, 8), { color: '#67E8F9', emissive: '#06B6D4' }, [0, 0.60, 0]);
      break;
    case 'hacker':
      addPart(builder, head, 'Hood', new THREE.BoxGeometry(0.44, 0.42, 0.44), { color: '#0F172A' }, [0, 0.22, -0.03]);
      addPart(builder, head, 'CyberVisor', new THREE.BoxGeometry(0.34, 0.10, 0.08), { color: '#22C55E', emissive: '#16A34A' }, [0, 0.21, 0.20]);
      addPart(builder, leftArm, 'WristPad', new THREE.BoxGeometry(0.18, 0.08, 0.18), { color: '#22C55E', emissive: '#15803D' }, [0, -0.34, 0.04]);
      break;
    case 'pirate':
      addPart(builder, head, 'TricorneBase', new THREE.ConeGeometry(0.34, 0.20, 3), { color: '#1E293B' }, [0, 0.46, 0]);
      addPart(builder, head, 'PirateGoldTrim', new THREE.BoxGeometry(0.14, 0.08, 0.04), { color: '#F59E0B', emissive: '#D97706' }, [0, 0.44, 0.20]);
      addPart(builder, head, 'Eyepatch', new THREE.BoxGeometry(0.09, 0.08, 0.04), { color: '#020617' }, [-0.09, 0.21, 0.20]);
      addPart(builder, rightArm, 'HookCuff', new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10), { color: '#F59E0B', metalness: 0.8 }, [0, -0.52, 0]);
      break;
    case 'detective':
      addPart(builder, head, 'FedoraBrim', new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), { color: '#4C1D95' }, [0, 0.38, 0]);
      addPart(builder, head, 'FedoraTop', new THREE.BoxGeometry(0.32, 0.16, 0.34), { color: '#6B21A8' }, [0, 0.46, 0]);
      addPart(builder, torso, 'TrenchScarf', new THREE.BoxGeometry(0.34, 0.10, 0.32), { color: '#D8B4FE' }, [0, 0.56, 0.02]);
      addPart(builder, rightArm, 'Magnifier', new THREE.TorusGeometry(0.09, 0.025, 8, 16), { color: '#FBBF24', metalness: 0.85 }, [0, -0.52, 0.12]);
      break;
    case 'alien':
      addPart(builder, head, 'AntennaL', new THREE.CylinderGeometry(0.02, 0.03, 0.22, 8), { color: '#84CC16' }, [-0.12, 0.48, 0], quatTuple(0, 0, 0.25));
      addPart(builder, head, 'AntennaR', new THREE.CylinderGeometry(0.02, 0.03, 0.22, 8), { color: '#84CC16' }, [0.12, 0.48, 0], quatTuple(0, 0, -0.25));
      addPart(builder, head, 'OrbL', new THREE.SphereGeometry(0.05, 10, 8), { color: '#D9F99D', emissive: '#84CC16' }, [-0.15, 0.59, 0]);
      addPart(builder, head, 'OrbR', new THREE.SphereGeometry(0.05, 10, 8), { color: '#D9F99D', emissive: '#84CC16' }, [0.15, 0.59, 0]);
      break;
    case 'superhero':
      addPart(builder, torso, 'Cape', new THREE.BoxGeometry(0.46, 0.72, 0.04), { color: '#FACC15', emissive: '#B45309' }, [0, 0.22, -0.18], quatTuple(0.14, 0, 0));
      addPart(builder, head, 'HeroMask', new THREE.BoxGeometry(0.40, 0.10, 0.40), { color: '#EA580C' }, [0, 0.21, 0.01]);
      addPart(builder, leftArm, 'GauntletL', new THREE.BoxGeometry(0.18, 0.16, 0.18), { color: '#FACC15', metalness: 0.6 }, [0, -0.36, 0]);
      addPart(builder, rightArm, 'GauntletR', new THREE.BoxGeometry(0.18, 0.16, 0.18), { color: '#FACC15', metalness: 0.6 }, [0, -0.36, 0]);
      break;
    case 'gamer':
      addPart(builder, head, 'HeadbandArc', new THREE.BoxGeometry(0.44, 0.06, 0.14), { color: '#EC4899', emissive: '#DB2777' }, [0, 0.40, 0]);
      addPart(builder, head, 'EarCupL', new THREE.CylinderGeometry(0.10, 0.10, 0.08, 12), { color: '#38BDF8', emissive: '#0284C7' }, [-0.23, 0.21, 0], quatTuple(0, 0, Math.PI / 2));
      addPart(builder, head, 'EarCupR', new THREE.CylinderGeometry(0.10, 0.10, 0.08, 12), { color: '#EC4899', emissive: '#DB2777' }, [0.23, 0.21, 0], quatTuple(0, 0, Math.PI / 2));
      break;
    case 'adventurer':
    default:
      addPart(builder, head, 'Beanie', new THREE.SphereGeometry(0.24, 14, 10), { color: '#EF4444' }, [0, 0.34, 0]);
      addPart(builder, head, 'PomPom', new THREE.SphereGeometry(0.07, 10, 8), { color: '#FEF08A' }, [0, 0.56, -0.02]);
      addPart(builder, torso, 'Scarf', new THREE.BoxGeometry(0.38, 0.12, 0.34), { color: '#EF4444' }, [0, 0.56, 0.01]);
      addPart(builder, torso, 'Rucksack', new THREE.BoxGeometry(0.42, 0.50, 0.24), { color: '#713F12' }, [0, 0.30, -0.25]);
      break;
  }

  buildRigAnimations(builder, { pelvis, torso, head, leftArm, rightArm, leftLeg, rightLeg });

  return builder.toGlbBuffer(root);
}

fs.mkdirSync(OUTPUT_DIR, { recursive: true });

for (const spec of CHARACTER_SPECS) {
  const glb = generateCharacterGlb(spec);
  const outPath = path.join(OUTPUT_DIR, `${spec.id}.glb`);
  fs.writeFileSync(outPath, glb);
  console.log(`Generated ${spec.id}.glb (${glb.length} bytes)`);
}
