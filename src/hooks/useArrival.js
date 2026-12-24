import { useEffect, useRef, useState } from "react";

import { metersToDestination } from "@/utils/geo";

// Within this many meters of the destination counts as arrived. Walkers get
// a tighter circle; vehicles stop a little short (parking, the far kerb).
const WALK_ARRIVAL_METERS = 15;
const ARRIVAL_METERS = 100;
// Inside (or outside again) the circle for this many GPS fixes in a row
// (~1 s each), so one jumpy fix doesn't count.
const ARRIVAL_FIXES = 2;

// Farther than this from the destination turns arrived off again. Wider
// than the arrival circle, so GPS wobbling around its edge while parked
// doesn't flip the sheet back and forth.
const WALK_LEAVE_METERS = 30;
const LEAVE_METERS = 150;

export function arrivalMeters(mode) {
  return mode === "foot-walking" ? WALK_ARRIVAL_METERS : ARRIVAL_METERS;
}

function leaveMeters(mode) {
  return mode === "foot-walking" ? WALK_LEAVE_METERS : LEAVE_METERS;
}

// True while the user is at the destination during a trip: inside the
// circle turns it on, outside it again (drove away) turns it off; the trip
// itself doesn't end — the user taps End trip.
export default function useArrival({
  destination,
  route,
  userLngLat,
  started,
  mode,
}) {
  const [arrived, setArrived] = useState(false);
  const insideFixes = useRef(0);
  const outsideFixes = useRef(0);

  // Stop (or a cleared pin) resets it for the next trip.
  if (!started && arrived) setArrived(false);

  const line = route?.geometry.coordinates;
  const pin = destination?.lngLat;
  useEffect(() => {
    if (!started || !userLngLat || !pin) {
      insideFixes.current = 0;
      outsideFixes.current = 0;
      return;
    }
    const meters = metersToDestination(userLngLat, pin, line);
    insideFixes.current =
      meters <= arrivalMeters(mode) ? insideFixes.current + 1 : 0;
    outsideFixes.current =
      meters > leaveMeters(mode) ? outsideFixes.current + 1 : 0;
    if (insideFixes.current >= ARRIVAL_FIXES) setArrived(true);
    // Drove away again: back to the trip view.
    if (outsideFixes.current >= ARRIVAL_FIXES) setArrived(false);
  }, [started, userLngLat, pin, line, mode]);

  return started && arrived;
}
