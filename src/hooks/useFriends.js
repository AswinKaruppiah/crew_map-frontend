import { useMemo } from "react";

import { useRoom } from "@/context/room/RoomContext";
import { formatInitials } from "@/utils/format";
import { cumulativeDistances, pointAlong, snapToRoute } from "@/utils/geo";

// Distances along each route line, worked out once per line (a friend's
// route only changes on Start and reroute, their position every ~2 s).
const cumulativeByLine = new WeakMap();
function cumulativeOf(line) {
  let cumulative = cumulativeByLine.get(line);
  if (!cumulative) {
    cumulative = cumulativeDistances(line);
    cumulativeByLine.set(line, cumulative);
  }
  return cumulative;
}

// The part of `line` still ahead of `lngLat`: from their spot on it to the
// end, the part behind cut off — like this phone's own route during a trip.
function aheadOf(line, lngLat) {
  if (!line || line.length < 2) return null;
  const cumulative = cumulativeOf(line);
  const snap = snapToRoute(lngLat, line, cumulative, 0, Infinity);
  if (!snap) return null;
  return [
    pointAlong(line, cumulative, snap.index, snap.along),
    ...line.slice(snap.index + 1),
  ];
}

// The other members of the room, as the map draws them: everyone with a
// position, whatever their status; not this phone. A friend who reopened
// the app and rejoined is "not-started" but keeps their last position and
// route, so they stay on the map instead of vanishing until they start
// again. A friend who's never started (or left and rejoined) has no
// position, so isn't drawn. Each:
//   { phone, initials, lngLat, ahead, offline }
//   initials  first 2 letters of their name, for the avatar
//   ahead     [lng, lat] points of their route still to travel; null once
//             they've arrived (nothing left) or before their route comes in
//   offline   lost internet or closed the app: drawn faded at their last spot
//             (not when they left after arriving: shown as is)
//   arrived   reached the pin: green border
export default function useFriends() {
  const { room, session } = useRoom();
  const myPhone = session?.phone;

  return useMemo(() => {
    if (!room) return [];
    return room.members.flatMap((member) => {
      const live = room.live?.[member.phone];
      if (member.phone === myPhone || !live) return [];
      const route =
        member.status === "arrived" ? null : room.trips?.[member.phone]?.route;
      return [
        {
          phone: member.phone,
          initials: formatInitials(member.name),
          lngLat: live.lngLat,
          ahead: route ? aheadOf(route, live.lngLat) : null,
          offline: !member.isActive && !member.left,
          arrived: member.status === "arrived",
        },
      ];
    });
  }, [room, myPhone]);
}
