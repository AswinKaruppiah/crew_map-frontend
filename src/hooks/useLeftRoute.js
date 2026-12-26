import { useEffect, useMemo, useRef, useState } from "react";

import {
  NO_REROUTE_NEAR_PIN_METERS,
  OFF_ROUTE_FIXES,
  OFF_ROUTE_METERS,
  WALK_NO_REROUTE_NEAR_PIN_METERS,
  WRONG_WAY_DEGREES,
} from "@/hooks/useRouteProgress";
import {
  angleBetween,
  bearingDegrees,
  cumulativeDistances,
  metersToDestination,
  snapToRoute,
} from "@/utils/geo";

// Checked only while moving at least this fast (m/s, ~5 km/h, the same as
// LocationContext's MIN_COURSE_SPEED). Parked, GPS drift and an old
// direction would count as leaving the route.
const MIN_MOVING_SPEED = 1.4;

// Before Start, with a route on screen: true once the user has left it
// (missed a turn, drove away, or is going the wrong way), with the same
// limits as the trip's reroute (useRouteProgress). Back on the route for
// as many fixes turns it off again. Nothing is fetched here; the sheet
// asks the user first (Update route).
// Counted in GPS fixes, not time: a fix comes about once a second.
export default function useLeftRoute({
  route,
  userLngLat,
  userCourse,
  userSpeed,
  started,
  mode,
  destination,
}) {
  const line = route?.geometry.coordinates;
  const cumulative = useMemo(
    () => (line ? cumulativeDistances(line) : null),
    [line],
  );
  const isVehicle = mode !== "foot-walking";

  // Not state: changes every second and nothing draws it.
  const tracking = useRef({ line: null, offFixes: 0, onFixes: 0 });
  // The route line the user has left, or null.
  const [leftLine, setLeftLine] = useState(null);

  useEffect(() => {
    const tracked = tracking.current;
    if (started || !line || !userLngLat) {
      tracked.offFixes = 0;
      tracked.onFixes = 0;
      return;
    }
    // A new route starts fresh.
    if (tracked.line !== line) {
      tracked.line = line;
      tracked.offFixes = 0;
      tracked.onFixes = 0;
    }
    // Standing still or slow: no check, the button stays as it is.
    if (userSpeed == null || userSpeed < MIN_MOVING_SPEED) return;

    // The whole line: before Start the user may be anywhere along it.
    const snap = snapToRoute(userLngLat, line, cumulative, 0, Infinity);
    if (!snap) return;

    const wrongWay =
      isVehicle &&
      userCourse != null &&
      angleBetween(
        userCourse,
        bearingDegrees(line[snap.index], line[snap.index + 1]),
      ) > WRONG_WAY_DEGREES;
    // Close to the pin the last bit leaves the road on purpose.
    const nearDestination =
      !!destination &&
      metersToDestination(userLngLat, destination.lngLat, line) <=
        (isVehicle
          ? NO_REROUTE_NEAR_PIN_METERS
          : WALK_NO_REROUTE_NEAR_PIN_METERS);
    const off =
      !nearDestination && (snap.offset > OFF_ROUTE_METERS || wrongWay);

    if (off) {
      tracked.offFixes += 1;
      tracked.onFixes = 0;
      if (tracked.offFixes >= OFF_ROUTE_FIXES) setLeftLine(line);
    } else {
      tracked.onFixes += 1;
      tracked.offFixes = 0;
      if (tracked.onFixes >= OFF_ROUTE_FIXES) setLeftLine(null);
    }
  }, [
    started,
    line,
    cumulative,
    userLngLat,
    userCourse,
    userSpeed,
    isVehicle,
    destination,
  ]);

  return !started && !!line && leftLine === line;
}
