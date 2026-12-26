import { useEffect, useMemo, useRef, useState } from "react";

import {
  angleBetween,
  bearingDegrees,
  cumulativeDistances,
  distanceMeters,
  metersToDestination,
  pointAlong,
  remainingOnRoute,
  snapToRoute,
} from "@/utils/geo";

// Farther than this from the route line counts as off the route.
// (Exported: the check before Start, useLeftRoute, uses the same limits.)
export const OFF_ROUTE_METERS = 30;
// Off the route for this many GPS fixes in a row (~1 s each) before
// rerouting, so one jumpy fix doesn't trigger it.
export const OFF_ROUTE_FIXES = 2;
// On the line but heading more than this far from its direction counts as
// off the route too (turned around on the same road). Vehicles only: GPS
// direction is too loose for walkers, who also turn around for no reason.
export const WRONG_WAY_DEGREES = 120;
// At most one reroute per this long, to save the ORS quota.
const REROUTE_COOLDOWN_MS = 10_000;
// No reroute this close to the pin: the last bit to a pin off the road
// (a house, a campus) leaves the route on purpose, and ORS can't route
// there. Its own numbers, separate from the arrival distance.
export const NO_REROUTE_NEAR_PIN_METERS = 100;
export const WALK_NO_REROUTE_NEAR_PIN_METERS = 30;
// How far ahead of the last snapped spot to search on each fix.
const LOOK_AHEAD_METERS = 1000;

// Pace = how long the user really took ÷ how long ORS expected, over the
// last few minutes of driving. The time left is ORS's time × pace.
const PACE_WINDOW_MS = 4 * 60_000; // only recent driving counts
const PACE_TRUST_METERS = 500; // trusted fully only after this far
// Never faster than ORS: a fast stretch would otherwise carry over to the
// slower roads still ahead (towns, junctions, the last turns to the pin).
const MIN_PACE = 1;
const MAX_PACE = 2; // at most twice ORS's time, even after a long stop

// Live progress along `route` during a trip, updated on each GPS fix: the
// user is snapped to the route line and the rest of it is measured, with
// ORS's per-step times adjusted by the user's real pace.
// Off the route (too far from the line, or a vehicle heading the wrong way
// along it) for a few fixes → `reroute(userLngLat, course)`, except close to
// the destination, where the last few meters to an off-road pin leave the
// line on purpose. `course` is the direction of travel for vehicles, so the
// new route starts the way they're going; null for walkers.
//
// Returns, each null when not started or before the first fix on the route:
//   remaining  { distance (m), duration (s) } left
//   ahead      [lng, lat] points of the route still to travel, from the
//              user's spot on it to the end (the part behind is cut off)
//   onRouteLngLat  the user's spot on the line; null while off the route
export default function useRouteProgress({
  route,
  userLngLat,
  userCourse,
  started,
  reroute,
  destination,
  mode,
}) {
  const line = route?.geometry.coordinates;
  const cumulative = useMemo(
    () => (line ? cumulativeDistances(line) : null),
    [line],
  );
  const isVehicle = mode !== "foot-walking";

  // The last fix on the route: ORS's distance and time left, where on the
  // line it was (piece `index`, `point`), and the line it was measured on.
  // `offRoute` is set while later fixes are off the line; the rest stays.
  const [progress, setProgress] = useState(null);
  // The user's pace (1 = exactly as ORS expects), updated every second.
  const [pace, setPace] = useState(1);

  // Not state: these change every second and nothing draws them.
  const tracking = useRef({
    line: null, // route line being followed
    index: 0, // piece of it the last fix snapped to
    offFixes: 0, // off-route fixes in a row
    reroutedAt: 0,
    reroutedFrom: null, // where the last reroute was asked from
    lastLeft: null, // ORS's { distance, duration } left at the last fix
    covered: 0, // meters driven this trip
    expected: 0, // seconds ORS expected for the part driven
    samples: [], // { time, expected } once a second, for the pace window
  });

  // Each GPS fix: snap to the route, measure what's left, add what was just
  // driven to the totals.
  useEffect(() => {
    const tracked = tracking.current;
    if (!started || !line || !userLngLat) {
      tracked.line = null; // next Start begins from the route's start
      tracked.reroutedFrom = null;
      return;
    }

    // New route (Start, or a reroute): snap from its beginning. Its first fix
    // only sets a starting point; the trip totals carry on.
    if (tracked.line !== line) {
      tracked.line = line;
      tracked.index = 0;
      tracked.offFixes = 0;
      tracked.lastLeft = null;
    }

    const snap = snapToRoute(
      userLngLat,
      line,
      cumulative,
      tracked.index,
      LOOK_AHEAD_METERS,
    );
    if (!snap) return;

    const wrongWay =
      isVehicle &&
      userCourse != null &&
      angleBetween(
        userCourse,
        bearingDegrees(line[snap.index], line[snap.index + 1]),
      ) > WRONG_WAY_DEGREES;

    if (snap.offset > OFF_ROUTE_METERS || wrongWay) {
      // Off the route: keep the last numbers and the cut line until the new
      // route arrives. The arrow goes back to the real GPS spot only after
      // OFF_ROUTE_FIXES in a row, so weak GPS (indoors) bouncing in and out
      // of the limit doesn't make it jump between the line and the GPS spot.
      tracked.offFixes += 1;
      if (tracked.offFixes >= OFF_ROUTE_FIXES) {
        setProgress((last) =>
          last?.line === line && !last.offRoute
            ? { ...last, offRoute: true }
            : last,
        );
      }
      const now = Date.now();
      const nearDestination =
        destination &&
        metersToDestination(userLngLat, destination.lngLat, line) <=
          (isVehicle
            ? NO_REROUTE_NEAR_PIN_METERS
            : WALK_NO_REROUTE_NEAR_PIN_METERS);
      // Still where the last reroute was asked from: a new one would come
      // back the same (e.g. standing far from the road, where routes can't
      // start), so wait until the user has moved.
      const movedSinceReroute =
        !tracked.reroutedFrom ||
        distanceMeters(tracked.reroutedFrom, userLngLat) > OFF_ROUTE_METERS;
      if (
        !nearDestination &&
        movedSinceReroute &&
        tracked.offFixes >= OFF_ROUTE_FIXES &&
        now - tracked.reroutedAt > REROUTE_COOLDOWN_MS
      ) {
        tracked.reroutedAt = now;
        tracked.reroutedFrom = userLngLat;
        tracked.offFixes = 0;
        reroute(userLngLat, isVehicle ? userCourse : null);
      }
      return;
    }

    tracked.offFixes = 0;
    tracked.index = snap.index;
    const left = remainingOnRoute(snap.along, cumulative, route);
    if (tracked.lastLeft) {
      tracked.covered += Math.max(0, tracked.lastLeft.distance - left.distance);
      tracked.expected += Math.max(
        0,
        tracked.lastLeft.duration - left.duration,
      );
    }
    tracked.lastLeft = left;
    setProgress({
      line,
      ...left,
      index: snap.index,
      point: pointAlong(line, cumulative, snap.index, snap.along),
      offRoute: false,
    });
  }, [
    started,
    line,
    cumulative,
    route,
    userLngLat,
    userCourse,
    isVehicle,
    reroute,
    destination,
    mode,
  ]);

  // Every second during a trip: work out the pace. A timer, not the GPS fixes,
  // because standing still sends few fixes, and the time should still grow.
  useEffect(() => {
    if (!started) return;
    const tracked = tracking.current;
    tracked.covered = 0;
    tracked.expected = 0;
    tracked.samples = [{ time: Date.now(), expected: 0 }];

    const timer = setInterval(() => {
      const now = Date.now();
      const { samples, expected, covered } = tracked;
      samples.push({ time: now, expected });
      // Forget driving older than the window, keeping one sample at its start.
      while (samples.length > 2 && now - samples[1].time >= PACE_WINDOW_MS) {
        samples.shift();
      }

      const oldest = samples[0];
      const actualSeconds = (now - oldest.time) / 1000;
      const expectedSeconds = expected - oldest.expected;
      const rawPace =
        expectedSeconds > 0 ? actualSeconds / expectedSeconds : MAX_PACE;
      const limitedPace = Math.min(MAX_PACE, Math.max(MIN_PACE, rawPace));
      // Near the start, stay close to ORS (pace 1): one red light in the
      // first minute shouldn't double the time.
      const trust = Math.min(1, covered / PACE_TRUST_METERS);
      const nextPace = 1 + trust * (limitedPace - 1);
      setPace(Math.round(nextPace * 100) / 100);
    }, 1000);

    return () => {
      clearInterval(timer);
      setPace(1);
    };
  }, [started]);

  // Only a result for this trip's current route; a stale one (before Start,
  // after Stop, or from the route before a reroute) counts as none. During a
  // reroute the old line stays on screen, so its numbers stay too.
  // Memoised so the trip context only changes when the values do.
  const current = started && progress?.line === line ? progress : null;
  const remaining = useMemo(
    () =>
      current && {
        distance: current.distance,
        duration: current.duration * pace,
      },
    [current, pace],
  );
  const ahead = useMemo(
    () => current && [current.point, ...current.line.slice(current.index + 1)],
    [current],
  );
  const onRouteLngLat = current && !current.offRoute ? current.point : null;

  return { remaining, ahead, onRouteLngLat };
}
