import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneHierarchy } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getCharacterModelConfig } from '../data/characterModels';

const loader = new GLTFLoader();
const modelCache = new Map(); // characterId -> Promise<{ scene, animations, config }>

/**
 * Loads and caches a character GLB exactly once across the entire app.
 * Reuses the in-flight Promise if multiple players use the same character simultaneously.
 */
export function loadCharacterModel(characterId) {
  const config = getCharacterModelConfig(characterId);
  if (modelCache.has(config.characterId)) {
    return modelCache.get(config.characterId);
  }

  const promise = new Promise((resolve, reject) => {
    loader.load(
      config.modelUrl,
      (gltf) => {
        resolve({
          scene: gltf.scene,
          animations: gltf.animations || [],
          config,
        });
      },
      undefined,
      (error) => {
        modelCache.delete(config.characterId);
        reject(error);
      }
    );
  });

  modelCache.set(config.characterId, promise);
  return promise;
}

/**
 * Instantiates an independent animated character clone sharing cached buffers.
 */
export async function instantiateCharacter(characterId, initialClip = 'Idle') {
  const { scene, animations, config } = await loadCharacterModel(characterId);
  const root = cloneHierarchy(scene);
  root.scale.setScalar(config.scale);
  root.position.y = config.yOffset;

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};

  animations.forEach((clip) => {
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    actions[clip.name] = action;
  });

  const startName = actions[initialClip] ? initialClip : config.clips.idle;
  if (actions[startName]) {
    actions[startName].reset().play();
  }

  return {
    characterId: config.characterId,
    config,
    root,
    mixer,
    actions,
    currentActionName: startName,
  };
}

/**
 * Smoothly cross-fades between Idle, Walk, and Run clips without sudden snapping.
 */
export function crossFadeAnimation(instance, nextClipName, fadeSeconds = 0.25) {
  if (!instance || !instance.actions) return;
  const targetName = instance.actions[nextClipName] ? nextClipName : instance.config.clips.idle;
  if (instance.currentActionName === targetName) return;

  const prevAction = instance.actions[instance.currentActionName];
  const nextAction = instance.actions[targetName];
  if (!nextAction) return;

  nextAction.reset();
  nextAction.setEffectiveTimeScale(1);
  nextAction.setEffectiveWeight(1);
  nextAction.play();

  if (prevAction && prevAction !== nextAction) {
    prevAction.crossFadeTo(nextAction, fadeSeconds, true);
  }

  instance.currentActionName = targetName;
}

/**
 * Stops animation mixer and releases per-instance references while keeping shared GLB buffers cached.
 */
export function disposeCharacterInstance(instance) {
  if (!instance) return;
  if (instance.mixer) {
    instance.mixer.stopAllAction();
    if (instance.root) {
      instance.mixer.uncacheRoot(instance.root);
    }
  }
  if (instance.root && instance.root.parent) {
    instance.root.parent.remove(instance.root);
  }
}

export function clearCharacterModelCache() {
  modelCache.clear();
}
