import Animated, { useAnimatedStyle } from "react-native-reanimated";

import Show from "@/components/Show";
import { useRoom } from "@/context/room/RoomContext";
import { useTrip } from "@/context/trip/TripContext";

import { TAB_BAR_OVERLAP } from "../TripTabBar";

import LeaveRoomButton from "./LeaveRoomButton";
import LocateButton from "./LocateButton";
import MapStyleButton from "./MapStyleButton";

// Map buttons, stacked bottom-right. They ride on top of the destination
// sheet: as it slides up, gets dragged or slides away, they stay just above
// it. `sheetTop` (the sheet's top edge, from the top of the screen) and
// `screenHeight` are shared values, so this runs on the UI thread with no
// re-renders.
export default function MapButtons() {
  const { satellite, toggleSatellite, centerOnUser, sheetTop, screenHeight } =
    useTrip();
  const code = useRoom().session?.code;
  // Resting spot with no sheet: 20px above the tab bar. This screen ends at
  // the tab bar, which already covers the home bar, but its rounded top
  // reaches TAB_BAR_OVERLAP up over the map.
  const bottom = TAB_BAR_OVERLAP + 20;

  const liftStyle = useAnimatedStyle(() => {
    const sheetHeight = screenHeight.get() - sheetTop.get();
    // Lift only once the sheet reaches the buttons; keep a 24px gap above it.
    const lift = Math.max(0, sheetHeight + 24 - bottom);
    return { transform: [{ translateY: -lift }] };
  });

  return (
    <>
      {/* Bottom-left, level with the locate button: Leave room, in a room. */}
      <Show>
        <Show.If isTrue={!!code}>
          <Animated.View
            // +6 centers the 44px pill on the 56px locate button.
            style={[{ position: "absolute", left: 20, bottom: bottom + 6 }, liftStyle]}
          >
            <LeaveRoomButton code={code} />
          </Animated.View>
        </Show.If>
      </Show>
      <Animated.View
        style={[{ position: "absolute", right: 20, bottom, gap: 12 }, liftStyle]}
      >
        <MapStyleButton satellite={satellite} onPress={toggleSatellite} />
        <LocateButton onPress={centerOnUser} />
      </Animated.View>
    </>
  );
}
