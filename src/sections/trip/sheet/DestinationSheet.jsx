import { router, useIsFocused } from "expo-router";
import { BottomSheet } from "heroui-native";
import { Navigation, RefreshCw, Route, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import Show from "@/components/Show";
import { useRoom } from "@/context/room/RoomContext";
import { TripPortalBridge, useTrip } from "@/context/trip/TripContext";
import useAppToast from "@/hooks/useAppToast";
import useProfile from "@/hooks/useProfile";

import RouteError from "./RouteError";
import RouteHint from "./RouteHint";
import RouteOptions from "./RouteOptions";
import RouteOptionsLoading from "./RouteOptionsLoading";
import ShareWithFriends from "./ShareWithFriends";
import TravelModePicker from "./TravelModePicker";
import TripSummary from "./TripSummary";

// Bottom sheet for the chosen destination. Opens when a pin is dropped;
// tapping X (top right) removes the pin. Pick how to travel, then
// Directions draws the routes from the user to here, listed below the modes.
// No overlay, so the map behind stays usable.
export default function DestinationSheet() {
  const trip = useTrip();
  const {
    destination,
    clearDestination,
    clearStep,
    canClear,
    routeQuery,
    showDirections,
    started,
    ended,
    startTrip,
    leftRoute,
    updateRoute,
    sheetTop,
    setSheetHeight,
  } = trip;
  const { hasProfile } = useProfile();
  const { session } = useRoom();
  const { toast } = useAppToast();
  // Start without a name or phone: say why, then open the Profile tab.
  const goToProfile = () => {
    toast.show({
      variant: "warning",
      label: "Complete your profile",
      description: "Add your name and phone number to start a trip.",
    });
    router.push("/profile");
  };
  // The sheet draws in a portal above every screen, so hide it while another
  // tab (Profile, Room, History) is open on top of the trip screen.
  const isFocused = useIsFocused();

  // Remember the last place, so the text stays while the sheet slides away.
  const [place, setPlace] = useState(destination);
  if (destination && destination !== place) setPlace(destination);

  return (
    <BottomSheet
      isOpen={!!destination && isFocused}
      // Swiped down: remove the pin too. Not when it closed because another
      // tab opened; the pin stays for when the user comes back.
      onOpenChange={(open) => !open && isFocused && clearDestination()}
    >
      <BottomSheet.Portal>
        {/* The portal draws outside TripProvider; pass the trip state in so
            TravelModePicker and RouteOptions can use useTrip(). */}
        <TripPortalBridge value={trip}>
          <BottomSheet.Content
            backgroundClassName="bg-brand-white"
            // Not draggable at all (dragging could leave it stuck half-way,
            // its content pushed off screen); the Clear button removes the pin.
            enablePanDownToClose={false}
            enableHandlePanningGesture={false}
            enableContentPanningGesture={false}
            handleComponent={null}
            // The sheet writes its top edge here every frame (map buttons follow
            // it) and reports its height (routes are fitted above it).
            animatedPosition={sheetTop}
            contentContainerProps={{
              onLayout: (event) =>
                setSheetHeight(event.nativeEvent.layout.height),
            }}
          >
            {/* Room at the top, now there is no handle bar. */}
            <View className="pt-4">
              {/* Once the trip is started: only its time, distance and Stop.
                  After End trip: still "You've arrived" (Route again). */}
              <Show>
                <Show.If isTrue={started || ended}>
                  <TripSummary />
                </Show.If>
                <Show.Else>
                  {/* Place name and address; room on the right for the X. */}
                  <View className="pr-12">
                    <BottomSheet.Title
                      numberOfLines={1}
                      className="font-helvetica-medium text-lg text-brand-black"
                    >
                      {place?.name}
                    </BottomSheet.Title>
                    <Show>
                      <Show.If isTrue={!!place?.address}>
                        <BottomSheet.Description
                          numberOfLines={1}
                          className="mt-0.5 font-helvetica text-sm text-black/50"
                        >
                          {place?.address}
                        </BottomSheet.Description>
                      </Show.If>
                    </Show>
                  </View>
                  {/* X (clear) in the sheet's top-right corner. Routes first,
                      then the pin on the next tap. Hidden when only a room's
                      pin is left (it stays until the room is left). */}
                  <Show>
                    <Show.If isTrue={canClear}>
                      <Pressable
                        onPress={clearStep}
                        accessibilityRole="button"
                        accessibilityLabel="Clear"
                        hitSlop={8}
                        className="absolute -top-2 -right-2 size-9 items-center justify-center rounded-full bg-black/5 active:opacity-60"
                      >
                        <X size={18} color="#000000" strokeWidth={2} />
                      </Pressable>
                    </Show.If>
                  </Show>

                  <View className="mt-6 gap-2">
                    <TravelModePicker />
                    {/* TanStack's states, in order: routes (kept on screen during a
                  background refresh), first load, failed, not asked yet.
                  All four are the same height, so the sheet never resizes
                  and the buttons below stay put. */}
                    <Show>
                      <Show.If isTrue={!!routeQuery.data}>
                        <RouteOptions />
                      </Show.If>
                      <Show.ElseIf isTrue={routeQuery.isLoading}>
                        <RouteOptionsLoading />
                      </Show.ElseIf>
                      <Show.ElseIf isTrue={routeQuery.isError}>
                        <RouteError />
                      </Show.ElseIf>
                      <Show.Else>
                        <RouteHint />
                      </Show.Else>
                    </Show>
                  </View>

                  <View className="mt-7 flex-row">
                    {/* Directions until routes are shown, then Start; Update
                        route instead of Start while the user is off the
                        route on screen (while it loads: Finding…). */}
                    <Show>
                      <Show.If isTrue={!!routeQuery.data && leftRoute}>
                        <Pressable
                          onPress={updateRoute}
                          className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-brand-black active:opacity-80"
                        >
                          <RefreshCw
                            size={18}
                            color="#FFFFFF"
                            strokeWidth={1.75}
                          />
                          <Text className="font-helvetica text-base text-brand-white">
                            Update route
                          </Text>
                        </Pressable>
                      </Show.If>
                      <Show.ElseIf isTrue={!!routeQuery.data}>
                        <Pressable
                          // No name or phone yet: fill in the profile first.
                          onPress={hasProfile ? startTrip : goToProfile}
                          className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-brand-black active:opacity-80"
                        >
                          <Navigation
                            size={18}
                            color="#FFFFFF"
                            strokeWidth={1.75}
                          />
                          <Text className="font-helvetica text-base text-brand-white">
                            Start
                          </Text>
                        </Pressable>
                      </Show.ElseIf>
                      <Show.Else>
                        <Pressable
                          onPress={showDirections}
                          // Any request running (first load, refresh or retry).
                          disabled={routeQuery.isFetching}
                          className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-brand-black active:opacity-80"
                        >
                          <Route size={18} color="#FFFFFF" strokeWidth={1.75} />
                          <Text className="font-helvetica text-base text-brand-white">
                            <Show>
                              <Show.If isTrue={routeQuery.isLoading}>
                                Finding…
                              </Show.If>
                              <Show.Else>Directions</Show.Else>
                            </Show>
                          </Text>
                        </Pressable>
                      </Show.Else>
                    </Show>
                  </View>

                  {/* In a room: its code, the friends in it and Leave.
                      (Create room comes only once started; see
                      TripSummary.) */}
                  <Show>
                    <Show.If isTrue={!!session}>
                      <View className="mt-4">
                        <ShareWithFriends />
                      </View>
                    </Show.If>
                  </Show>
                </Show.Else>
              </Show>
            </View>
          </BottomSheet.Content>
        </TripPortalBridge>
      </BottomSheet.Portal>
    </BottomSheet>
  );
}
