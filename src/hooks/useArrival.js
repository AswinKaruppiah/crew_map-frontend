import { useEffect, useRef, useState } from "react";

import { metersToDestination } from "@/utils/geo";

// Within this many meters of the destination counts as arrived. Walkers get
// a tighter circle; vehicles stop a little short (parking, the far kerb).
const WALK_ARRIVAL_METERS = 15;
const ARRIVAL_METERS = 300;
// Inside the circle for this many GPS fixes in a row (~1 s each), so one
// jumpy fix doesn't count.
const ARRIVAL_FIXES = 2;

export function arrivalMeters(mode) {
  return mode === "foot-walking" ? WALK_ARRIVAL_METERS : ARRIVAL_METERS;
}

// True once the user reaches the destination during a trip. Stays true
// (GPS drifting while parked doesn't undo it) until the trip is stopped;
// the trip itself doesn't end — the user taps End trip.
export default function useArrival({
  destination,
  route,
  userLngLat,
  started,
  mode,
}) {
  const [arrived, setArrived] = useState(false);
  const insideFixes = useRef(0);

  // Stop (or a cleared pin) resets it for the next trip.
  if (!started && arrived) setArrived(false);

  const line = route?.geometry.coordinates;
  const pin = destination?.lngLat;
  useEffect(() => {
    if (!started || !userLngLat || !pin) {
      insideFixes.current = 0;
      return;
    }
    const meters = metersToDestination(userLngLat, pin, line);
    insideFixes.current =
      meters <= arrivalMeters(mode) ? insideFixes.current + 1 : 0;
    if (insideFixes.current >= ARRIVAL_FIXES) setArrived(true);
  }, [started, userLngLat, pin, line, mode]);

  return started && arrived;
}
