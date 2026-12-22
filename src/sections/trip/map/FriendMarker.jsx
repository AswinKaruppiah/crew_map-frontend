import { Marker } from "@maplibre/maplibre-react-native";
import { memo } from "react";

import FriendAvatar from "@/components/FriendAvatar";
import { MARKER_Z } from "@/constants/map";
import useAnimatedLngLat from "@/hooks/useAnimatedLngLat";

// A friend on the map: their avatar (black, initials in white, white
// border). Positions come every ~2 s, so it glides over 2 s between them
// instead of jumping. Faded while they're offline (frozen at their last
// spot).
function FriendMarker({ phone, initials, lngLat, offline, arrived }) {
  const shown = useAnimatedLngLat(lngLat, 2000);
  if (!shown) return null;

  return (
    <Marker
      id={`friend-${phone}`}
      lngLat={shown}
      anchor="center"
      // Under this phone's own arrow (see MARKER_Z).
      style={{ zIndex: MARKER_Z.friend }}
    >
      <FriendAvatar initials={initials} offline={offline} arrived={arrived} />
    </Marker>
  );
}

export default memo(FriendMarker);
