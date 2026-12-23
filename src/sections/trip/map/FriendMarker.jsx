import { Marker } from "@maplibre/maplibre-react-native";
import { memo } from "react";

import FriendAvatar from "@/components/FriendAvatar";
import { MARKER_Z } from "@/constants/map";
// A friend on the map: their avatar (black, initials in white, white
// border), at the gliding position Friends works out. Faded while they're
// offline (frozen at their last spot).
function FriendMarker({ phone, initials, lngLat, offline, arrived }) {
  if (!lngLat) return null;

  return (
    <Marker
      id={`friend-${phone}`}
      lngLat={lngLat}
      anchor="center"
      // Under this phone's own arrow (see MARKER_Z).
      style={{ zIndex: MARKER_Z.friend }}
    >
      <FriendAvatar initials={initials} offline={offline} arrived={arrived} />
    </Marker>
  );
}

export default memo(FriendMarker);
