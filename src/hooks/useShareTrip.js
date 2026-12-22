import { useEffect, useEffectEvent, useRef, useState } from "react";

import { useRoom } from "@/context/room/RoomContext";
import { useTrip } from "@/context/trip/TripContext";
import useUserLocation from "@/hooks/useUserLocation";

// The fastest the position is sent: one update every 2 s at most.
const LOCATION_EVERY = 2_000;

// This phone's status in the room, from the trip:
//   not-started  hasn't tapped Start yet
//   driving      trip running
//   arrived      reached the pin (the app's own arrival rule, see useArrival);
//                stays after End trip, and when back in that room
//   stopped      tapped Stop before reaching the pin
// Start again after Stop: driving again.
function nextStatus(previous, started, arrived, ended) {
  if (started) return arrived ? "arrived" : "driving";
  if (ended) return "arrived";
  if (previous === "driving") return "stopped";
  return previous;
}

// While this phone is in a room, sends its own trip to the room (every
// member does the same; the creator is no different):
//   - the trip (destination, mode, route line) on Start, on every reroute
//     and after a reconnect
//   - the position (where, heading, speed, distance and time left) as GPS
//     updates come in, at most every 2 s. Not a timer: GPS fixes arrive
//     about every second, and any within 2 s of the last one sent is skipped
//   - the status when it changes and after a reconnect; on Stop / Arrive
//     with the final position, so friends see exactly where it ended
// Used on the trip screen; renders nothing.
export default function useShareTrip() {
  const {
    started,
    arrived,
    ended,
    destination,
    mode,
    routeQuery,
    selectedRoute,
    remaining,
    speed,
  } = useTrip();
  const { userLngLat, userCourse } = useUserLocation();
  const { connected, shareTrip, shareLocation, shareStatus, reportStatus } =
    useRoom();

  const route = routeQuery.data?.routes[selectedRoute];
  const sharing = started && connected && !!route;
  // The position also keeps going after End trip, so friends see the user
  // walk over to them.
  const sharingLocation = connected && ((started && !!route) || ended);

  // The position as friends get it. Until the first GPS fix on the route,
  // the whole route's numbers (the same the sheet shows); none once the
  // routes are cleared (End trip).
  // An effect event: always reads the latest values, without them being
  // effect dependencies.
  const liveNow = useEffectEvent(() => {
    if (!userLngLat) return undefined;
    const left = remaining ?? route;
    return {
      lngLat: userLngLat,
      heading: userCourse,
      speed,
      remaining: left
        ? { distance: left.distance, duration: left.duration }
        : null,
    };
  });

  // The trip: a new route object means a reroute; `connected` turning true
  // again means a reconnect — both send it again.
  useEffect(() => {
    if (!sharing) return;
    shareTrip({
      destination: { name: destination.name, lngLat: destination.lngLat },
      mode,
      route: route.geometry.coordinates,
    });
  }, [sharing, destination, mode, route, shareTrip]);

  // The position, on GPS updates, skipping any within 2 s of the last one.
  const lastSent = useRef(0);
  useEffect(() => {
    if (!sharingLocation || !userLngLat) return;
    const now = Date.now();
    if (now - lastSent.current < LOCATION_EVERY) return;
    lastSent.current = now;
    shareLocation(liveNow());
  }, [sharingLocation, userLngLat, shareLocation]);

  // The status, worked out while rendering from the trip.
  const [status, setStatus] = useState("not-started");
  const next = nextStatus(status, started, arrived, ended);
  if (next !== status) setStatus(next);

  // Always kept in the room context, in a room or not: the next join or
  // rejoin carries it, so friends never see an old status flash up first.
  useEffect(() => reportStatus(status), [status, reportStatus]);

  // Sent when it changes or we (re)connect, with the position once started
  // (not droppable, unlike the 2 s updates). So friends always get one:
  // on Start even if this phone never moves (the first 2 s update can be
  // dropped while the big route is still sending, and standing still sends
  // no more), and on Stop / Arrive exactly where it ended.
  useEffect(() => {
    if (!connected) return;
    shareStatus(status, status === "not-started" ? undefined : liveNow());
  }, [connected, status, shareStatus]);
}
