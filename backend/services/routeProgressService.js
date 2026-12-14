const PROGRESS_TIERS = [
  { min: 100, color: '#047857', label: 'Dark Green (Arrived)' },
  { min: 80, color: '#16A34A', label: 'Green (80–99%)' },
  { min: 60, color: '#4ADE80', label: 'Light Green (60–80%)' },
  { min: 40, color: '#EAB308', label: 'Yellow (40–60%)' },
  { min: 20, color: '#F97316', label: 'Orange (20–40%)' },
  { min: 0, color: '#EF4444', label: 'Red (0–20%)' },
];

function getProgressAppearance(progressPercent, reachedDestination = false) {
  if (reachedDestination || progressPercent >= 100) {
    return PROGRESS_TIERS[0];
  }
  const pct = Math.max(0, Math.min(99, progressPercent));
  const tier = PROGRESS_TIERS.find((t) => pct >= t.min && t.min < 100);
  return tier || PROGRESS_TIERS[PROGRESS_TIERS.length - 1];
}

/**
 * Computes route progress strictly from actual road route distance travelled vs remaining,
 * rather than straight-line distance.
 */
function calculateRouteProgress({
  initialRouteDistanceMeters,
  remainingRouteDistanceMeters,
  totalDurationSeconds,
  reachedDestination = false,
}) {
  if (reachedDestination) {
    const appearance = getProgressAppearance(100, true);
    return {
      progressPercent: 100,
      routeColor: appearance.color,
      progressTierLabel: appearance.label,
      travelledDistanceMeters: Math.max(0, Math.round(initialRouteDistanceMeters || 0)),
      remainingDistanceMeters: 0,
      estimatedTravelSeconds: 0,
    };
  }

  const baseline = Math.max(1, initialRouteDistanceMeters || remainingRouteDistanceMeters || 1);
  const remaining = Math.max(0, Math.round(remainingRouteDistanceMeters ?? baseline));
  const travelled = Math.max(0, Math.round(baseline - remaining));

  // Clamp non-arrived progress between 0 and 99 so 100% is reserved for verified destination arrival
  const rawPct = Math.round((travelled / baseline) * 100);
  const progressPercent = Math.max(0, Math.min(99, rawPct));
  const appearance = getProgressAppearance(progressPercent, false);

  // Scale ETA proportionally to remaining route distance
  const durationRatio = remaining / baseline;
  const estimatedTravelSeconds = totalDurationSeconds
    ? Math.max(15, Math.round(totalDurationSeconds * Math.min(1.25, durationRatio)))
    : Math.max(15, Math.round(remaining / 5));

  return {
    progressPercent,
    routeColor: appearance.color,
    progressTierLabel: appearance.label,
    travelledDistanceMeters: travelled,
    remainingDistanceMeters: remaining,
    estimatedTravelSeconds,
  };
}

module.exports = {
  PROGRESS_TIERS,
  getProgressAppearance,
  calculateRouteProgress,
};
