const EARTH_RADIUS_METERS = 6371000;
const toRadians = (degrees) => (degrees * Math.PI) / 180;

// Straight-line distance in meters between two [lng, lat] points (haversine).
export function distanceMeters([lng1, lat1], [lng2, lat2]) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

// A circle of `meters` around [lng, lat], as a GeoJSON Polygon of `points`
// corners (MapLibre has no circle in meters). Flat-earth offsets: exact
// enough for a few hundred meters.
export function circlePolygon([lng, lat], meters, points = 64) {
  const dLat = (meters / EARTH_RADIUS_METERS) * (180 / Math.PI);
  const dLng = dLat / Math.cos(toRadians(lat));
  const ring = [];
  for (let i = 0; i <= points; i += 1) {
    const angle = (i / points) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(angle), lat + dLat * Math.sin(angle)]);
  }
  return { type: "Polygon", coordinates: [ring] };
}

// How many screen points (dp) the map moved between two [lng, lat] centres
// at `zoom`. MapLibre's world is 512 points wide at zoom 0, doubling with
// each zoom level.
export function screenDistance(from, to, zoom) {
  const metersPerPoint =
    (2 * Math.PI * EARTH_RADIUS_METERS * Math.cos(toRadians(from[1]))) /
    (512 * 2 ** zoom);
  return distanceMeters(from, to) / metersPerPoint;
}

// The smallest turn between two bearings, in degrees (0..180).
export function bearingDifference(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}

// Distance along a line of [lng, lat] points, from its start to each point.
export function cumulativeDistances(line) {
  const cumulative = [0];
  for (let i = 1; i < line.length; i++) {
    cumulative.push(cumulative[i - 1] + distanceMeters(line[i - 1], line[i]));
  }
  return cumulative;
}

// The closest spot on `line` to `point`. Searches forward only, from piece
// `fromIndex` up to `lookAhead` meters along the line, so a road that loops
// back near itself can't pull the snap onto a later part of the route.
// `cumulative` is cumulativeDistances(line).
// Returns { index (piece of the line), along (meters from the start),
// offset (meters from the line) }, or null for a line with under 2 points.
export function snapToRoute(point, line, cumulative, fromIndex, lookAhead) {
  // Flat x/y in meters around `point`; plenty exact over a few kilometres.
  const [lng0, lat0] = point;
  const metersPerDegree = toRadians(1) * EARTH_RADIUS_METERS;
  const kx = metersPerDegree * Math.cos(toRadians(lat0));
  const toXY = ([lng, lat]) => [
    (lng - lng0) * kx,
    (lat - lat0) * metersPerDegree,
  ];

  let best = null;
  const limit = cumulative[fromIndex] + lookAhead;
  for (let i = fromIndex; i < line.length - 1; i++) {
    if (i > fromIndex && cumulative[i] > limit) break;
    const [ax, ay] = toXY(line[i]);
    const [bx, by] = toXY(line[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    // How far along this piece the closest spot is, 0..1.
    const t = lengthSquared
      ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSquared))
      : 0;
    const offset = Math.hypot(ax + t * dx, ay + t * dy);
    if (!best || offset < best.offset) {
      const pieceLength = cumulative[i + 1] - cumulative[i];
      best = { index: i, along: cumulative[i] + t * pieceLength, offset };
    }
  }
  return best;
}

// Distance (m) and time (s) left on `route` from `along` meters into it.
// Time: the rest of the current ORS step plus every later step, so slow and
// fast parts of the road keep their own pace. Both are scaled to ORS's own
// totals, so at the start they match what the route cards showed.
export function remainingOnRoute(along, cumulative, route) {
  const length = cumulative[cumulative.length - 1];
  if (!length) return { distance: 0, duration: 0 };
  const fractionLeft = Math.max(0, length - along) / length;

  let duration = 0;
  if (route.steps?.length) {
    for (const step of route.steps) {
      const start = cumulative[step.wayPoints[0]];
      const end = cumulative[step.wayPoints[1]];
      if (end <= along) continue; // already passed
      if (start >= along) duration += step.duration;
      else duration += (step.duration * (end - along)) / (end - start);
    }
  } else {
    duration = route.duration * fractionLeft;
  }

  return { distance: route.distance * fractionLeft, duration };
}

// Direction from one [lng, lat] point to another, in degrees from north
// (0 = north, 90 = east).
export function bearingDegrees([lng1, lat1], [lng2, lat2]) {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dLng = toRadians(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Meters from `point` to the destination: the closer of the dropped pin and
// the end of the route line. ORS ends routes on the nearest road, so a pin
// off the road (in a park, a building) may never be reached exactly.
export function metersToDestination(point, pinLngLat, line) {
  const toPin = distanceMeters(point, pinLngLat);
  if (!line?.length) return toPin;
  return Math.min(toPin, distanceMeters(point, line[line.length - 1]));
}

// The [lng, lat] point `along` meters into `line`, on its piece `index`
// (as returned by snapToRoute). `cumulative` is cumulativeDistances(line).
export function pointAlong(line, cumulative, index, along) {
  const start = cumulative[index];
  const length = cumulative[index + 1] - start;
  const t = length ? Math.min(1, Math.max(0, (along - start) / length)) : 0;
  const [lng1, lat1] = line[index];
  const [lng2, lat2] = line[index + 1];
  return [lng1 + (lng2 - lng1) * t, lat1 + (lat2 - lat1) * t];
}

// The box around [lng, lat] points, as [west, south, east, north] — the
// same shape as a route's bounds, for fitting them on the map.
export function boundsOf(points) {
  let [west, south] = points[0];
  let [east, north] = points[0];
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

// How far apart two directions are, in degrees (0–180).
export function angleBetween(a, b) {
  const difference = Math.abs(a - b) % 360;
  return difference > 180 ? 360 - difference : difference;
}
