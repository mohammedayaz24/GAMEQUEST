const { getOrCreateEvent } = require('../services/eventService');
const { calculateDistanceMeters } = require('../services/geofenceService');

let cachedRoute = null;

async function getEvent(req, res) {
  try {
    const event = await getOrCreateEvent();
    return res.json({ event });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch event configuration.' });
  }
}

async function getEventRoute(req, res) {
  try {
    const event = await getOrCreateEvent();
    const { startLocation, destination } = event;

    if (cachedRoute) {
      return res.json(cachedRoute);
    }

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLocation.lng},${startLocation.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(osrmUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const route = data?.routes?.[0];
        if (route?.geometry?.coordinates?.length) {
          cachedRoute = {
            source: 'osrm',
            distanceMeters: Math.round(route.distance),
            durationSeconds: Math.round(route.duration),
            geometry: route.geometry,
          };
          return res.json(cachedRoute);
        }
      }
    } catch {
      // Fallback to direct Vellore corridor waypoints below
    }

    const fallbackDistance = calculateDistanceMeters(
      startLocation.lat,
      startLocation.lng,
      destination.lat,
      destination.lng
    );

    const fallbackPayload = {
      source: 'fallback',
      distanceMeters: fallbackDistance,
      durationSeconds: Math.round(fallbackDistance / 5),
      geometry: {
        type: 'LineString',
        coordinates: [
          [startLocation.lng, startLocation.lat],
          [79.1342, 12.9278],
          [79.1319, 12.9225],
          [destination.lng, destination.lat],
        ],
      },
    };
    return res.json(fallbackPayload);
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load route.' });
  }
}

module.exports = { getEvent, getEventRoute };
