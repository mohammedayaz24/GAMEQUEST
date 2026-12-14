import maplibregl from 'maplibre-gl';
import * as THREE from 'three';
import {
  crossFadeAnimation,
  disposeCharacterInstance,
  instantiateCharacter,
} from '../../three/characterModelCache';
import { calculateDistanceMeters } from '../../utils/geo';

function computeBearingDeg(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function shortestAngleDeg(fromDeg, toDeg) {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Shared single-WebGL-context MapLibre CustomLayer rendering up to 25 animated
 * 3D GLB player avatars walking smoothly along real-world coordinates.
 */
export function createMapAvatarLayer3D() {
  let map = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let lastFrameMs = performance.now();
  let disposed = false;

  // playerId -> avatar state
  const avatars = new Map();

  function syncPlayers(visiblePlayers = []) {
    if (disposed) return;
    const nowWallMs = Date.now();
    const nowPerfMs = performance.now();
    const nextIds = new Set();

    visiblePlayers.forEach((p) => {
      nextIds.add(p.playerId);
      const existing = avatars.get(p.playerId);
      const lastUpdatedMs = p.lastUpdated ? new Date(p.lastUpdated).getTime() : nowWallMs;
      const isStale = nowWallMs - lastUpdatedMs > 25000;
      const isAccurate = !Number.isFinite(p.accuracy) || p.accuracy <= 60;
      const reached = p.playerStatus === 'Reached Destination';

      if (!existing) {
        const entry = {
          playerId: p.playerId,
          characterId: p.characterId,
          currentLng: p.longitude,
          currentLat: p.latitude,
          targetLng: p.longitude,
          targetLat: p.latitude,
          currentHeadingDeg: p.heading ?? 180,
          targetHeadingDeg: p.heading ?? 180,
          lastMovePerfMs: 0,
          lastGpsWallMs: lastUpdatedMs,
          accuracy: p.accuracy ?? 15,
          reached,
          isStale,
          isAccurate,
          speedMps: 0,
          container: new THREE.Group(),
          instance: null,
          loading: true,
        };
        entry.container.matrixAutoUpdate = false;
        avatars.set(p.playerId, entry);
        if (scene) scene.add(entry.container);

        instantiateCharacter(p.characterId, 'Idle')
          .then((inst) => {
            const current = avatars.get(p.playerId);
            if (disposed || !current || current !== entry) {
              disposeCharacterInstance(inst);
              return;
            }
            current.instance = inst;
            current.loading = false;
            current.container.add(inst.root);
            map?.triggerRepaint();
          })
          .catch(() => {
            entry.loading = false;
          });
      } else {
        // Reload if player character changed
        if (existing.characterId !== p.characterId) {
          if (existing.instance) {
            disposeCharacterInstance(existing.instance);
            existing.instance = null;
          }
          existing.characterId = p.characterId;
          instantiateCharacter(p.characterId, 'Idle').then((inst) => {
            if (disposed || !avatars.has(p.playerId)) {
              disposeCharacterInstance(inst);
              return;
            }
            existing.instance = inst;
            existing.container.add(inst.root);
          });
        }

        const movedMeters = calculateDistanceMeters(
          existing.targetLat,
          existing.targetLng,
          p.latitude,
          p.longitude
        );

        if (movedMeters >= 2 && !isStale && isAccurate && !reached) {
          const dtSec = Math.max(0.5, (lastUpdatedMs - existing.lastGpsWallMs) / 1000);
          existing.speedMps = movedMeters / dtSec;
          existing.targetHeadingDeg = computeBearingDeg(
            existing.targetLat,
            existing.targetLng,
            p.latitude,
            p.longitude
          );
          existing.lastMovePerfMs = nowPerfMs;

          // Only snap on extreme >800m jumps (e.g., initial teleport); interpolate normal movement
          if (movedMeters > 800) {
            existing.currentLat = p.latitude;
            existing.currentLng = p.longitude;
          }
        }

        existing.targetLat = p.latitude;
        existing.targetLng = p.longitude;
        existing.lastGpsWallMs = lastUpdatedMs;
        existing.accuracy = p.accuracy ?? 15;
        existing.reached = reached;
        existing.isStale = isStale;
        existing.isAccurate = isAccurate;
      }
    });

    // Remove & dispose avatars that left solo view (e.g., joined confirmed convoy or stopped GPS)
    for (const [pid, entry] of avatars.entries()) {
      if (!nextIds.has(pid)) {
        if (entry.container && scene) scene.remove(entry.container);
        if (entry.instance) disposeCharacterInstance(entry.instance);
        avatars.delete(pid);
      }
    }

    map?.triggerRepaint();
  }

  return {
    id: 'quest-3d-avatars',
    type: 'custom',
    renderingMode: '3d',
    syncPlayers,

    onAdd(mapInstance, gl) {
      map = mapInstance;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      const ambient = new THREE.AmbientLight(0xffffff, 1.05);
      const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
      sun.position.set(40, -60, 120);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
      rim.position.set(-40, 60, 60);
      scene.add(ambient, sun, rim);

      for (const entry of avatars.values()) {
        scene.add(entry.container);
      }

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
      lastFrameMs = performance.now();
    },

    render(gl, matrix) {
      if (disposed || !renderer || !scene || !camera || !map) return;

      const nowPerfMs = performance.now();
      const nowWallMs = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowPerfMs - lastFrameMs) / 1000));
      lastFrameMs = nowPerfMs;

      const zoom = map.getZoom();
      // Keeps avatars visually clear across zoom levels 12..18
      const desiredMeters = Math.max(14, Math.min(48, 28 * Math.pow(2, 14.8 - zoom)));

      for (const entry of avatars.values()) {
        // Smooth coordinate interpolation
        const interpAlpha = Math.min(1, dt * 3.5);
        entry.currentLng += (entry.targetLng - entry.currentLng) * interpAlpha;
        entry.currentLat += (entry.targetLat - entry.currentLat) * interpAlpha;

        // Smooth heading rotation
        const hDiff = shortestAngleDeg(entry.currentHeadingDeg, entry.targetHeadingDeg);
        entry.currentHeadingDeg =
          (entry.currentHeadingDeg + hDiff * Math.min(1, dt * 6) + 360) % 360;

        // Determine Walk vs Run vs Idle animation state
        const remainingStepMeters = calculateDistanceMeters(
          entry.currentLat,
          entry.currentLng,
          entry.targetLat,
          entry.targetLng
        );
        const staleNow = nowWallMs - entry.lastGpsWallMs > 25000;
        const recentlyMoved = nowPerfMs - entry.lastMovePerfMs < 3800;

        let nextClip = 'Idle';
        if (!entry.reached && !staleNow && entry.isAccurate && (remainingStepMeters >= 1 || recentlyMoved)) {
          nextClip = entry.speedMps >= 3.8 ? 'Run' : 'Walk';
        }

        if (entry.instance) {
          crossFadeAnimation(entry.instance, nextClip, 0.25);
          entry.instance.mixer.update(dt);
        }

        // Project onto MapLibre Mercator space
        const mc = maplibregl.MercatorCoordinate.fromLngLat(
          [entry.currentLng, entry.currentLat],
          0
        );
        const s = mc.meterInMercatorCoordinateUnits() * desiredMeters;
        const hRad = THREE.MathUtils.degToRad(entry.currentHeadingDeg);

        const m = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z);
        m.multiply(new THREE.Matrix4().makeScale(s, -s, s));
        m.multiply(new THREE.Matrix4().makeRotationZ(-hRad));
        m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
        m.multiply(new THREE.Matrix4().makeRotationY(Math.PI));

        entry.container.matrix.copy(m);
        entry.container.matrixWorldNeedsUpdate = true;
      }

      camera.projectionMatrix = new THREE.Matrix4().fromArray(matrix);
      renderer.resetState();
      renderer.render(scene, camera);

      if (avatars.size > 0) {
        map.triggerRepaint();
      }
    },

    onRemove() {
      disposed = true;
      for (const entry of avatars.values()) {
        if (entry.instance) disposeCharacterInstance(entry.instance);
      }
      avatars.clear();
      if (renderer) {
        renderer.dispose();
        renderer = null;
      }
      scene = null;
      camera = null;
      map = null;
    },
  };
}
