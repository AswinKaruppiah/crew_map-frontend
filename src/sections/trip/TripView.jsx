import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { BackHandler, View } from "react-native";

import { TripProvider, useTrip } from "@/context/trip/TripContext";
import useMemberLeftToast from "@/hooks/useMemberLeftToast";
import useShareTrip from "@/hooks/useShareTrip";

import MapButtons from "./controls/MapButtons";
import ExitConfirm from "./ExitConfirm";
import FriendsPanel from "./FriendsPanel";
import TripMap from "./map/TripMap";
import DestinationSheet from "./sheet/DestinationSheet";
import TripLogo from "./TripLogo";

// The trip screen: the map, its buttons and the destination sheet. They share
// state through TripProvider instead of props.
export default function TripView() {
  return (
    <TripProvider>
      <TripLayout />
    </TripProvider>
  );
}

function TripLayout() {
  const { screenHeight, destination, started, clearStep } = useTrip();
  const [exitOpen, setExitOpen] = useState(false);
  // In a room: send this phone's trip, position and status to friends, and
  // say when a friend leaves.
  useShareTrip();
  useMemberLeftToast();

  // Android back on the map, when there's no screen behind it (back would
  // leave the app). During a trip it does nothing; the user taps Stop.
  // While the sheet is open, back works like its X: the routes first, then
  // the pin. Once the sheet is closed, it asks before leaving. Only while
  // the map is the screen on show; on other tabs back works as usual.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (router.canGoBack()) return false; // normal back
          if (started) return true; // ignored: Stop ends the trip
          if (destination) clearStep();
          else setExitOpen(true);
          return true; // handled: don't leave yet
        },
      );
      return () => subscription.remove();
    }, [destination, started, clearStep]),
  );

  return (
    <View
      className="flex-1"
      onLayout={(event) => screenHeight.set(event.nativeEvent.layout.height)}
    >
      <TripMap />
      <TripLogo />
      <MapButtons />
      <DestinationSheet />
      {/* After the sheet: opens over it. */}
      <FriendsPanel />
      <ExitConfirm open={exitOpen} setOpen={setExitOpen} />
    </View>
  );
}
