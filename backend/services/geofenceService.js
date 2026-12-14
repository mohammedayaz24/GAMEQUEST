const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

function validateCoordinates(latitude, longitude, accuracy) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const acc = accuracy === undefined || accuracy === null ? 25 : Number(accuracy);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { valid: false, message: 'Invalid latitude coordinate.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { valid: false, message: 'Invalid longitude coordinate.' };
  }
  if (!Number.isFinite(acc) || acc < 0 || acc > 50000) {
    return { valid: false, message: 'Invalid GPS accuracy value.' };
  }

  return {
    valid: true,
    latitude: lat,
    longitude: lng,
    accuracy: Math.round(acc),
  };
}

const MAX_ARRIVAL_ACCURACY_METERS = 150;

function evaluateGeofenceArrival({
  latitude,
  longitude,
  accuracy,
  destinationLat,
  destinationLng,
  geofenceRadiusMeters,
}) {
  const distanceMeters = calculateDistanceMeters(
    latitude,
    longitude,
    destinationLat,
    destinationLng
  );

  const accuracyOk = Number.isFinite(accuracy) && accuracy <= MAX_ARRIVAL_ACCURACY_METERS;
  const insideGeofence = distanceMeters <= geofenceRadiusMeters;

  return {
    distanceMeters,
    insideGeofence,
    accuracyOk,
    arrived: insideGeofence && accuracyOk,
  };
}

module.exports = {
  MAX_ARRIVAL_ACCURACY_METERS,
  calculateDistanceMeters,
  validateCoordinates,
  evaluateGeofenceArrival,
};
