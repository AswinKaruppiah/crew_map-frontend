import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { BackHandler, View } from "react-native";

import { TripProvider, useTrip } from "@/context/trip/TripContext";
import useAppToast from "@/hooks/useAppToast";
import useMemberLeftToast from "@/hooks/useMemberLeftToast";
import useShareTrip from "@/hooks/useShareTrip";

import MapButtons from "./controls/MapButtons";
import ExitConfirm from "./ExitConfirm";
import FriendsPanel from "./FriendsPanel";
import TripMap from "./map/TripMap";
import DestinationSheet from "./sheet/DestinationSheet";
import TripLogo from "./TripLogo";

// Shortest time between two "Trip in progress" toasts from Android back.
const HINT_GAP_MS = 3000;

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
  const { screenHeight, destination, started, arrived, clearStep } = useTrip();
  const { toast } = useAppToast();
  const lastHintAt = useRef(0);
  const [exitOpen, setExitOpen] = useState(false);
  // In a room: send this phone's trip, position and status to friends, and
  // say when a friend leaves.
  useShareTrip();
  useMemberLeftToast();

  // Android back on the map, when there's no screen behind it (back would
  // leave the app). During a trip it stays put and a toast says to tap Stop
  // (End trip once arrived).
  // While the sheet is open, back works like its X: the routes first, then
  // the pin. Once the sheet is closed, it asks before leaving. Only while
  // the map is the screen on show; on other tabs back works as usual.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (router.canGoBack()) return false; // normal back
          if (started) {
            // Stop (or End trip) ends the trip; say so instead of nothing.
            // Once per few seconds, so repeated presses don't stack toasts.
            const now = Date.now();
            if (now - lastHintAt.current < HINT_GAP_MS) return true;
            lastHintAt.current = now;
            toast.show({
              variant: "default",
              label: "Trip in progress",
              description: arrived
                ? "Tap End trip to finish."
                : "Tap Stop to end the trip.",
            });
            return true;
          }
          if (destination) clearStep();
          else setExitOpen(true);
          return true; // handled: don't leave yet
        },
      );
      return () => subscription.remove();
    }, [destination, started, arrived, clearStep, toast]),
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
