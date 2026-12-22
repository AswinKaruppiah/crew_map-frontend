import { useMemo } from "react";

import { useRoom } from "@/context/room/RoomContext";
import { formatInitials } from "@/utils/format";

// Order in the list: arrived first, then on the way (closest to the pin
// first), then not started yet.
const RANK = { arrived: 0, driving: 1, stopped: 1, "not-started": 2 };

// Everyone else in the room, for the trip sheet's friends list — unlike the
// map (useFriends), this includes those who haven't started, so a friend
// shows here as soon as they join. Not this phone. Each:
//   { phone, name, initials, status, offline, lngLat, remaining, speed, mode }
//   lngLat     their last position, or null before they've started
//   remaining  { distance (m), duration (s) } left, or null
//   speed      m/s, or null when not known
//   mode       how they travel ("driving-car", "cycling-regular",
//              "foot-walking", from their trip), or null before they start
export default function useFriendsList() {
  const { room, session } = useRoom();
  const myPhone = session?.phone;

  return useMemo(() => {
    if (!room) return [];
    return room.members
      .filter((member) => member.phone !== myPhone)
      .map((member) => {
        const live = room.live?.[member.phone];
        return {
          phone: member.phone,
          name: member.name,
          initials: formatInitials(member.name),
          status: member.status ?? "not-started",
          // Left after arriving: kept at the pin, not shown as offline.
          offline: !member.isActive && !member.left,
          lngLat: live?.lngLat ?? null,
          remaining: live?.remaining ?? null,
          speed: live?.speed ?? null,
          mode: room.trips?.[member.phone]?.mode ?? null,
        };
      })
      .sort(
        (a, b) =>
          RANK[a.status] - RANK[b.status] ||
          (a.remaining?.distance ?? Infinity) -
            (b.remaining?.distance ?? Infinity),
      );
  }, [room, myPhone]);
}
