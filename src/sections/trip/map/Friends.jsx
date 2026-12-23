import { useMemo } from "react";

import useAnimatedLngLats from "@/hooks/useAnimatedLngLats";
import useFriends from "@/hooks/useFriends";

import FriendMarker from "./FriendMarker";
import FriendRoutes from "./FriendRoutes";

// The other members of the room on the trip map: their routes (the part
// still ahead) and their avatars. Reads the room itself, so friends' updates
// every ~1 s re-render only this, not the map around it.
//
// Positions come every ~1 s, so avatars glide over 1 s between them instead
// of jumping. Each route line starts from where the avatar is shown, not
// their latest position, so there's no gap while the avatar catches up.
export default function Friends() {
  const friends = useFriends();

  const targets = useMemo(
    () => Object.fromEntries(friends.map((f) => [f.phone, f.lngLat])),
    [friends],
  );
  const shown = useAnimatedLngLats(targets, 1000);

  const routes = friends.map((friend) => {
    const at = shown[friend.phone];
    return at && friend.ahead ? { ...friend, ahead: [at, ...friend.ahead] } : friend;
  });

  return (
    <>
      <FriendRoutes friends={routes} />
      {friends.map((friend) => (
        <FriendMarker
          key={friend.phone}
          phone={friend.phone}
          initials={friend.initials}
          lngLat={shown[friend.phone]}
          offline={friend.offline}
          arrived={friend.arrived}
        />
      ))}
    </>
  );
}
