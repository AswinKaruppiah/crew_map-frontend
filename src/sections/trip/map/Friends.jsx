import useFriends from "@/hooks/useFriends";

import FriendMarker from "./FriendMarker";
import FriendRoutes from "./FriendRoutes";

// The other members of the room on the trip map: their routes (the part
// still ahead) and their avatars. Reads the room itself, so friends' updates
// every ~2 s re-render only this, not the map around it.
export default function Friends() {
  const friends = useFriends();

  return (
    <>
      <FriendRoutes friends={friends} />
      {friends.map((friend) => (
        <FriendMarker
          key={friend.phone}
          phone={friend.phone}
          initials={friend.initials}
          lngLat={friend.lngLat}
          offline={friend.offline}
          arrived={friend.arrived}
        />
      ))}
    </>
  );
}
