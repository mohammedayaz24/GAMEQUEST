import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getCharacterById } from '../../data/characters';
import { formatDistance, formatEta } from '../../utils/geo';
import { getVehicleVisual } from './vehicleIcons';
import { createMapAvatarLayer3D } from './MapAvatarLayer3D';
import Map2DFallback from './Map2DFallback';

const VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

const RASTER_FALLBACK_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      paint: {
        'raster-brightness-max': 0.85,
        'raster-saturation': -0.25,
      },
    },
  ],
};

function createCirclePolygon(centerLng, centerLat, radiusMeters, steps = 48) {
  const coords = [];
  const earthRadius = 6371000;
  const latRad = (centerLat * Math.PI) / 180;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * 2 * Math.PI;
    const dLat = (radiusMeters * Math.cos(angle)) / earthRadius;
    const dLng = (radiusMeters * Math.sin(angle)) / (earthRadius * Math.cos(latRad));
    coords.push([
      centerLng + (dLng * 180) / Math.PI,
      centerLat + (dLat * 180) / Math.PI,
    ]);
  }
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [coords] },
  };
}

function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export default function LiveMap3D({
  mode3D = true,
  startCoords,
  destCoords,
  routeGeometry,
  locations = [],
  playerRoutes = [],
  convoys = [],
  mapFilter = 'all',
  currentPlayerId,
  geofenceRadiusMeters = 120,
  focusTarget,
  fitBoundsNonce = 0,
  onSelectConvoy,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const avatarLayerRef = useRef(null);
  const playerMarkersRef = useRef(new Map());
  const convoyMarkersRef = useRef(new Map());
  const pulseAnimRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(() => !isWebGLAvailable());
  const [mapReady, setMapReady] = useState(false);

  // Only players in a convoy with 2+ confirmed members transition into the shared vehicle
  const confirmedVehicleMemberSet = useMemo(() => {
    const set = new Set();
    convoys.forEach((c) => {
      if ((c.confirmedCount || 0) >= 2) {
        c.members.forEach((m) => {
          if (m.confirmedTogether) set.add(m.playerId);
        });
      }
    });
    return set;
  }, [convoys]);

  const anyProximityMemberSet = useMemo(() => {
    const set = new Set();
    convoys.forEach((c) => c.memberIds.forEach((id) => set.add(id)));
    return set;
  }, [convoys]);

  const visibleLocations = useMemo(() => {
    return locations.filter((loc) => {
      if (mapFilter === 'reached') return loc.playerStatus === 'Reached Destination';
      if (mapFilter === 'convoys') return false;
      if (mapFilter === 'individual') return true;
      // 'all': show solo & unconfirmed players as 3D walking avatars; confirmed convoy riders ride in vehicle
      return !confirmedVehicleMemberSet.has(loc.playerId);
    });
  }, [locations, mapFilter, confirmedVehicleMemberSet]);

  const visibleConvoys = useMemo(() => {
    if (mapFilter === 'individual' || mapFilter === 'reached') return [];
    if (mapFilter === 'convoys') return convoys;
    // 'all': display vehicle markers for convoys that have 2+ confirmed members
    return convoys.filter((c) => (c.confirmedCount || 0) >= 2);
  }, [convoys, mapFilter]);

  const routesGeoJson = useMemo(() => {
    const visibleIds = new Set(
      locations
        .filter((loc) => {
          if (mapFilter === 'reached') return loc.playerStatus === 'Reached Destination';
          if (mapFilter === 'convoys') return anyProximityMemberSet.has(loc.playerId);
          return true;
        })
        .map((l) => l.playerId)
    );

    const features = playerRoutes
      .filter((r) => visibleIds.has(r.playerId) && r.geometry?.coordinates?.length >= 2)
      .map((r) => ({
        type: 'Feature',
        properties: {
          playerId: r.playerId,
          routeColor: r.routeColor || '#EF4444',
          isCurrentUser: r.playerId === currentPlayerId,
        },
        geometry: r.geometry,
      }));

    return { type: 'FeatureCollection', features };
  }, [playerRoutes, locations, mapFilter, anyProximityMemberSet, currentPlayerId]);

  // Initialize MapLibre GL JS instance
  useEffect(() => {
    if (webglFailed || !containerRef.current) return undefined;

    let map;
    let usedFallbackStyle = false;

    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: mode3D ? VECTOR_STYLE_URL : RASTER_FALLBACK_STYLE,
        center: [
          (startCoords.lng + destCoords.lng) / 2,
          (startCoords.lat + destCoords.lat) / 2,
        ],
        zoom: 14.2,
        pitch: mode3D ? 55 : 0,
        bearing: mode3D ? -15 : 0,
        antialias: true,
      });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    mapRef.current = map;

    const addQuestLayers = () => {
      // Enable 3D buildings if vector building source exists
      if (mode3D && !map.getLayer('quest-3d-buildings')) {
        const layers = map.getStyle()?.layers || [];
        const buildingLayer = layers.find((l) => l.id.includes('building') && l['source-layer']);
        if (buildingLayer) {
          try {
            map.addLayer({
              id: 'quest-3d-buildings',
              source: buildingLayer.source,
              'source-layer': buildingLayer['source-layer'],
              type: 'fill-extrusion',
              minzoom: 14,
              paint: {
                'fill-extrusion-color': '#1e293b',
                'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 12],
                'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                'fill-extrusion-opacity': 0.65,
              },
            });
          } catch {
            // Skip 3D building layer if style lacks height properties
          }
        }
      }

      // Geofence circle around Periyar Park
      if (!map.getSource('dest-geofence')) {
        map.addSource('dest-geofence', {
          type: 'geojson',
          data: createCirclePolygon(destCoords.lng, destCoords.lat, geofenceRadiusMeters),
        });
        map.addLayer({
          id: 'dest-geofence-fill',
          type: 'fill',
          source: 'dest-geofence',
          paint: { 'fill-color': '#10B981', 'fill-opacity': 0.16 },
        });
        map.addLayer({
          id: 'dest-geofence-line',
          type: 'line',
          source: 'dest-geofence',
          paint: { 'line-color': '#10B981', 'line-width': 2.5 },
        });
      }

      // Base Event Corridor Line
      const routeData = {
        type: 'Feature',
        geometry: routeGeometry || {
          type: 'LineString',
          coordinates: [
            [startCoords.lng, startCoords.lat],
            [destCoords.lng, destCoords.lat],
          ],
        },
      };

      if (!map.getSource('quest-route')) {
        map.addSource('quest-route', { type: 'geojson', data: routeData });
        map.addLayer({
          id: 'quest-route-line',
          type: 'line',
          source: 'quest-route',
          paint: {
            'line-color': '#38BDF8',
            'line-width': 2.5,
            'line-opacity': 0.35,
            'line-dasharray': [2, 2],
          },
        });
      }

      // Individual Dynamic-Coloured Player Routes
      if (!map.getSource('player-routes-source')) {
        map.addSource('player-routes-source', {
          type: 'geojson',
          data: routesGeoJson,
        });
        map.addLayer({
          id: 'player-routes-glow',
          type: 'line',
          source: 'player-routes-source',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'routeColor'],
            'line-width': ['case', ['get', 'isCurrentUser'], 10, 7],
            'line-opacity': 0.25,
          },
        });
        map.addLayer({
          id: 'player-routes-line',
          type: 'line',
          source: 'player-routes-source',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'routeColor'],
            'line-width': ['case', ['get', 'isCurrentUser'], 5.5, 3.5],
            'line-opacity': 0.92,
          },
        });
      }

      // Shared 3D Walking Avatar CustomLayer (12 GLB characters, single WebGL context)
      if (mode3D && !map.getLayer('quest-3d-avatars')) {
        const avatarLayer = createMapAvatarLayer3D();
        avatarLayerRef.current = avatarLayer;
        map.addLayer(avatarLayer);
      }
    };

    map.on('load', () => {
      addQuestLayers();
      setMapReady(true);

      let step = 0;
      const dashSeq = [
        [2, 2],
        [1.5, 2.5],
        [1, 3],
        [2.5, 1.5],
      ];
      pulseAnimRef.current = setInterval(() => {
        if (map.getLayer('quest-route-line')) {
          step = (step + 1) % dashSeq.length;
          map.setPaintProperty('quest-route-line', 'line-dasharray', dashSeq[step]);
        }
      }, 500);
    });

    map.on('error', () => {
      if (!usedFallbackStyle) {
        usedFallbackStyle = true;
        try {
          map.setStyle(RASTER_FALLBACK_STYLE);
          map.once('styledata', () => addQuestLayers());
        } catch {
          setWebglFailed(true);
        }
      }
    });

    // Static Start Marker (Vellore New Bus Stand)
    const startEl = document.createElement('div');
    startEl.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="background:#F59E0B;color:#0B0F17;font-weight:700;font-size:11px;padding:4px 8px;border-radius:999px;box-shadow:0 4px 14px rgba(245,158,11,0.45);white-space:nowrap;">
          🚌 Vellore New Bus Stand
        </div>
      </div>`;
    new maplibregl.Marker({ element: startEl, anchor: 'bottom' })
      .setLngLat([startCoords.lng, startCoords.lat])
      .addTo(map);

    // Destination Beacon Marker (Periyar Park)
    const destEl = document.createElement('div');
    destEl.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="width:42px;height:42px;border-radius:999px;background:rgba(16,185,129,0.25);border:2px solid #10B981;display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 0 24px rgba(16,185,129,0.65);">
          🏁
        </div>
        <div style="margin-top:4px;background:#0B0F17;color:#6EE7B7;border:1px solid rgba(16,185,129,0.5);font-weight:700;font-size:11px;padding:2px 8px;border-radius:999px;white-space:nowrap;">
          Periyar Park (Finish)
        </div>
      </div>`;
    new maplibregl.Marker({ element: destEl, anchor: 'center' })
      .setLngLat([destCoords.lng, destCoords.lat])
      .addTo(map);

    return () => {
      if (pulseAnimRef.current) clearInterval(pulseAnimRef.current);
      playerMarkersRef.current.forEach((m) => m.remove());
      playerMarkersRef.current.clear();
      convoyMarkersRef.current.forEach((m) => m.remove());
      convoyMarkersRef.current.clear();
      avatarLayerRef.current = null;
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [mode3D, startCoords.lat, startCoords.lng, destCoords.lat, destCoords.lng, geofenceRadiusMeters, webglFailed]);

  // Sync base corridor route geometry
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !routeGeometry) return;
    const source = map.getSource('quest-route');
    if (source) {
      source.setData({ type: 'Feature', geometry: routeGeometry });
    }
  }, [routeGeometry, mapReady]);

  // Sync individual coloured player routes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource('player-routes-source');
    if (source) {
      source.setData(routesGeoJson);
    }
  }, [routesGeoJson, mapReady]);

  // Sync 3D Walking Avatars + floating name/distance labels
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (mode3D && avatarLayerRef.current) {
      avatarLayerRef.current.syncPlayers(visibleLocations);
    }

    const activeIds = new Set();
    const now = Date.now();

    visibleLocations.forEach((loc) => {
      activeIds.add(loc.playerId);
      const char = getCharacterById(loc.characterId);
      const isMe = loc.playerId === currentPlayerId;
      const distLabel = formatDistance(loc.remainingDistanceMeters);
      const etaLabel = formatEta(loc.estimatedTravelSeconds);
      const pct = loc.progressPercent ?? 0;
      const routeColor = loc.routeColor || char.primaryColor;
      const isStale = loc.lastUpdated && now - new Date(loc.lastUpdated).getTime() > 25000;

      const labelText = `${loc.name}${isMe ? ' (You)' : ''} · ${distLabel} · ${pct}%${
        loc.estimatedTravelSeconds > 0 ? ` (${etaLabel})` : ''
      }${isStale ? ' · Stale' : ''}`;

      let marker = playerMarkersRef.current.get(loc.playerId);
      if (!marker) {
        const el = document.createElement('div');
        el.className = 'quest-player-marker';
        // In 3D mode, render a compact overhead nameplate so the 3D walking GLB character stands clearly visible
        el.innerHTML = mode3D
          ? `
          <div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;transform:translateY(-38px);">
            <div class="marker-label" style="background:rgba(11,15,23,0.9);color:#F8FAFC;border:1px solid ${
              isMe ? '#F59E0B' : routeColor
            };font-size:11px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.45);">
              ${labelText}
            </div>
          </div>`
          : `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div class="marker-ring" style="width:38px;height:38px;border-radius:999px;background:#0B0F17;border:3px solid ${
              isMe ? '#F59E0B' : routeColor
            };display:flex;align-items:center;justify-content:center;font-size:19px;box-shadow:0 0 18px ${routeColor}99;opacity:${
              isStale ? 0.65 : 1
            };">
              ${char.emoji}
            </div>
            <div class="marker-label" style="margin-top:3px;background:rgba(11,15,23,0.92);color:#F8FAFC;border:1px solid ${routeColor}88;font-size:11px;font-weight:600;padding:2px 7px;border-radius:8px;white-space:nowrap;">
              ${labelText}
            </div>
          </div>`;
        marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([loc.longitude, loc.latitude])
          .addTo(map);
        playerMarkersRef.current.set(loc.playerId, marker);
      } else {
        marker.setLngLat([loc.longitude, loc.latitude]);
        const el = marker.getElement();
        const label = el.querySelector('.marker-label');
        const ring = el.querySelector('.marker-ring');
        if (label) {
          label.textContent = labelText;
          label.style.borderColor = isMe ? '#F59E0B' : `${routeColor}`;
        }
        if (ring) {
          ring.style.borderColor = isMe ? '#F59E0B' : routeColor;
          ring.style.opacity = isStale ? '0.65' : '1';
        }
      }
    });

    for (const [playerId, marker] of playerMarkersRef.current.entries()) {
      if (!activeIds.has(playerId)) {
        marker.remove();
        playerMarkersRef.current.delete(playerId);
      }
    }
  }, [visibleLocations, currentPlayerId, mode3D, mapReady]);

  // Sync confirmed convoy vehicle markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeConvoyIds = new Set();
    visibleConvoys.forEach((convoy) => {
      activeConvoyIds.add(convoy.convoyId);
      const vis = getVehicleVisual(convoy.vehicleType);
      const isConfirmed = (convoy.confirmedCount || 0) >= 2;
      const memberDots = convoy.members
        .slice(0, 5)
        .map((m) => getCharacterById(m.characterId).emoji)
        .join('');

      const labelText = `${isConfirmed ? vis.label : 'Potential Group'} (${convoy.memberCount}) · ${formatDistance(
        convoy.remainingDistanceMeters
      )} · ${convoy.groupProgressPercent}%`;

      let marker = convoyMarkersRef.current.get(convoy.convoyId);
      if (!marker) {
        const el = document.createElement('div');
        el.className = 'quest-convoy-marker';
        el.innerHTML = `
          <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
            <div class="vehicle-box" style="position:relative;width:54px;height:54px;border-radius:16px;background:rgba(11,15,23,0.95);border:2.5px ${
              isConfirmed ? 'solid' : 'dashed'
            } ${vis.accent};display:flex;align-items:center;justify-content:center;box-shadow:0 0 24px ${
          vis.accent
        }88;transform:perspective(260px) rotateX(14deg);">
              <div class="vehicle-icon">${vis.svg}</div>
              <span class="convoy-count" style="position:absolute;top:-7px;right:-7px;background:${vis.accent};color:#0B0F17;font-weight:800;font-size:11px;padding:1px 6px;border-radius:999px;">
                ${convoy.memberCount}
              </span>
            </div>
            <div class="convoy-dots" style="margin-top:2px;font-size:12px;letter-spacing:1px;">
              ${memberDots}${convoy.memberCount > 5 ? '…' : ''}
            </div>
            <div class="convoy-label" style="margin-top:2px;background:rgba(11,15,23,0.94);color:#F8FAFC;border:1px solid ${vis.accent};font-size:11px;font-weight:700;padding:2px 8px;border-radius:8px;white-space:nowrap;">
              ${labelText}
            </div>
          </div>`;
        el.addEventListener('click', () => {
          if (onSelectConvoy) onSelectConvoy(convoy.convoyId);
        });
        marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([convoy.centroid.longitude, convoy.centroid.latitude])
          .addTo(map);
        convoyMarkersRef.current.set(convoy.convoyId, marker);
      } else {
        marker.setLngLat([convoy.centroid.longitude, convoy.centroid.latitude]);
        const el = marker.getElement();
        const boxEl = el.querySelector('.vehicle-box');
        const countEl = el.querySelector('.convoy-count');
        const dotsEl = el.querySelector('.convoy-dots');
        const labelEl = el.querySelector('.convoy-label');
        const iconEl = el.querySelector('.vehicle-icon');
        if (boxEl) boxEl.style.borderStyle = isConfirmed ? 'solid' : 'dashed';
        if (countEl) countEl.textContent = String(convoy.memberCount);
        if (dotsEl) dotsEl.textContent = `${memberDots}${convoy.memberCount > 5 ? '…' : ''}`;
        if (labelEl) labelEl.textContent = labelText;
        if (iconEl) iconEl.innerHTML = vis.svg;
      }
    });

    for (const [cid, marker] of convoyMarkersRef.current.entries()) {
      if (!activeConvoyIds.has(cid)) {
        marker.remove();
        convoyMarkersRef.current.delete(cid);
      }
    }
  }, [visibleConvoys, onSelectConvoy]);

  // Smooth camera flyTo transitions
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo({
      center: [focusTarget.lng, focusTarget.lat],
      zoom: focusTarget.zoom || 15.6,
      pitch: mode3D ? 58 : 0,
      duration: 1000,
    });
  }, [focusTarget, mode3D]);

  // Fit all players, convoys, and routes in viewport
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitBoundsNonce) return;

    const bounds = new maplibregl.LngLatBounds(
      [startCoords.lng, startCoords.lat],
      [destCoords.lng, destCoords.lat]
    );
    bounds.extend([startCoords.lng, startCoords.lat]);
    bounds.extend([destCoords.lng, destCoords.lat]);

    locations.forEach((l) => bounds.extend([l.longitude, l.latitude]));
    convoys.forEach((c) => bounds.extend([c.centroid.longitude, c.centroid.latitude]));

    map.fitBounds(bounds, { padding: 65, maxZoom: 16, duration: 1000 });
  }, [fitBoundsNonce, locations, convoys, startCoords, destCoords]);

  if (webglFailed) {
    return (
      <Map2DFallback
        startCoords={startCoords}
        destCoords={destCoords}
        routeGeometry={routeGeometry}
        locations={visibleLocations}
        playerRoutes={playerRoutes}
        convoys={visibleConvoys}
        currentPlayerId={currentPlayerId}
        geofenceRadiusMeters={geofenceRadiusMeters}
        onSelectConvoy={onSelectConvoy}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-[440px] sm:h-[560px] w-full rounded-2xl border border-white/10 overflow-hidden shadow-2xl"
    />
  );
}
