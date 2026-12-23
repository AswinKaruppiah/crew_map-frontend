import { useEffect, useMemo } from "react";

import { useTrip } from "@/context/trip/TripContext";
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

  // Following a friend (Follow in the friends panel): the camera moves to
  // each new position of theirs, gliding along with their avatar. Once
  // they're off the map (they or this phone left the room), following
  // stops; the camera stays where it is, so it doesn't jump back to them
  // if they rejoin later. A small accidental touch on the map (snapBackCount
  // goes up) puts the camera straight back on them, like following yourself.
  const { followedFriend, followFriend, showFollowedFriend, snapBackCount } =
    useTrip();
  const followedLngLat = friends.find(
    (friend) => friend.phone === followedFriend,
  )?.lngLat;

  useEffect(() => {
    if (followedLngLat) showFollowedFriend(followedLngLat);
    else if (followedFriend) followFriend(null);
  }, [
    followedLngLat,
    followedFriend,
    followFriend,
    showFollowedFriend,
    snapBackCount,
  ]);

  const routes = friends.map((friend) => {
    const at = shown[friend.phone];
    return at && friend.ahead
      ? { ...friend, ahead: [at, ...friend.ahead] }
      : friend;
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
