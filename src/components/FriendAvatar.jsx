import { memo } from "react";
import { Text, View } from "react-native";

import {
  FRIEND_ARRIVED_EDGE_COLOR,
  FRIEND_COLOR,
  FRIEND_EDGE_COLOR,
  FRIEND_OFFLINE_OPACITY,
} from "@/constants/map";

// A friend's round avatar: black with their initials in white and a white
// border. The same on the map, in the room bar and in the friends panel.
// Faded while they're offline; a green border once they've `arrived`.
// `dot`: a status dot's colour class (see friendStatus), drawn at the
// bottom-right; none by default.
function FriendAvatar({
  initials,
  offline = false,
  arrived = false,
  size = 36,
  dot,
}) {
  return (
    // collapsable={false}: inside a map Marker, React Native would otherwise
    // flatten this box away and the Marker loses its content's size.
    <View
      collapsable={false}
      className="items-center justify-center rounded-full border-2"
      style={{
        width: size,
        height: size,
        backgroundColor: FRIEND_COLOR,
        borderColor: arrived ? FRIEND_ARRIVED_EDGE_COLOR : FRIEND_EDGE_COLOR,
        opacity: offline ? FRIEND_OFFLINE_OPACITY : 1,
      }}
    >
      {/* Line height = font size and no font padding: otherwise Android adds
          room above the letters and they sit high in the circle. */}
      <Text
        style={{
          color: FRIEND_EDGE_COLOR,
          // Smaller letters in the small avatars (room bar).
          fontSize: size < 36 ? 11 : 14,
          includeFontPadding: false,
          textAlignVertical: "center",
        }}
      >
        {initials}
      </Text>
      {dot ? (
        <View
          className={`absolute -right-0.5 -bottom-0.5 rounded-full border-2 border-brand-white ${dot}`}
          // Bigger on the full-size avatars (friends panel), small on the
          // stacked ones in the room bar.
          style={{ width: size < 36 ? 10 : 14, height: size < 36 ? 10 : 14 }}
        />
      ) : null}
    </View>
  );
}

export default memo(FriendAvatar);
