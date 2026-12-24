import {
  CircleCheck,
  CircleStop,
  Gauge,
  MapPinCheck,
  Route,
} from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import Show from "@/components/Show";
import { useRoom } from "@/context/room/RoomContext";
import { useTrip } from "@/context/trip/TripContext";
import useProfile from "@/hooks/useProfile";
import { formatDistance, formatDuration, formatSpeed } from "@/utils/format";

import ShareWithFriends from "./ShareWithFriends";

// What the sheet shows once the trip is started: the time and distance left
// (live from GPS; the route's full numbers until the first fix) and the
// current speed, with Stop beside them. Once the user reaches the destination: "You&rsquo;ve arrived" and
// End trip instead — the trip only ends when they tap it. In a room, Stop
// and End trip keep the user in it (friends see them as stopped / arrived);
// only Leave room takes them out.
export default function TripSummary() {
  const {
    routeQuery,
    selectedRoute,
    remaining,
    speed,
    arrived,
    stopTrip,
    endTrip,
    ended,
    routeAgain,
  } = useTrip();
  const route = routeQuery.data?.routes[selectedRoute];
  // After End trip the routes are gone, but "You've arrived" stays.
  if (!route && !ended) return null;

  return (
    <Show>
      <Show.If isTrue={arrived || ended}>
        <Arrived
          ended={ended}
          // Only before End trip; after it, neither shows.
          distance={ended ? null : (remaining ?? route)?.distance}
          speed={ended ? null : speed}
          onEnd={endTrip}
          onRouteAgain={routeAgain}
        />
      </Show.If>
      <Show.Else>
        <Remaining {...(remaining ?? route)} speed={speed} onStop={stopTrip} />
      </Show.Else>
    </Show>
  );
}

function Remaining({ distance, duration, speed, onStop }) {
  return (
    <View className="gap-5">
      <View className="flex-row items-center gap-4">
        <View className="flex-1 gap-1">
          <Text
            numberOfLines={1}
            className="font-helvetica-medium text-2xl leading-7 text-brand-black"
          >
            {formatDuration(duration)}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Route size={14} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
            <Text
              numberOfLines={1}
              className="font-helvetica text-sm text-black/50"
            >
              {formatDistance(distance)}
            </Text>
            {/* Hidden when the phone doesn't report a speed. */}
            <Show>
              <Show.If isTrue={speed != null}>
                <Text className="font-helvetica text-sm text-black/30">·</Text>
                <Gauge size={14} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
                <Text
                  numberOfLines={1}
                  className="font-helvetica text-sm text-black/50"
                >
                  {speed != null && formatSpeed(speed)}
                </Text>
              </Show.If>
            </Show>
          </View>
        </View>
        <Pressable
          onPress={onStop}
          className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-red-50 px-6 active:opacity-80"
        >
          <CircleStop size={18} color="#DC2626" strokeWidth={1.75} />
          <Text className="font-helvetica text-base text-red-600">Stop</Text>
        </Pressable>
      </View>
      <ShareWithFriends />
    </View>
  );
}

// In a room: its code, friends and Leave (nothing otherwise — no Create room
// once arrived).
function RoomIfIn() {
  const { session } = useRoom();
  return (
    <Show>
      <Show.If isTrue={!!session}>
        <ShareWithFriends />
      </Show.If>
    </Show>
  );
}

// Distance left to the pin and live speed under the place name, before End
// trip only; each hidden when there's none.
function Arrived({ ended, distance, speed, onEnd, onRouteAgain }) {
  const { destination } = useTrip();
  // The name from the Profile tab, if the user has saved one.
  const name = useProfile().profile.name.trim();

  return (
    <View className="gap-5">
      <View className="flex-row items-center gap-4">
        <View className="h-12 w-12 items-center justify-center rounded-full bg-green-50">
          <MapPinCheck size={24} color="#16A34A" strokeWidth={1.75} />
        </View>
        <View className="flex-1 gap-1">
          <Text
            numberOfLines={1}
            className="font-helvetica-medium text-2xl leading-7 text-brand-black"
          >
            You&rsquo;ve arrived{name ? `, ${name}` : ""}
          </Text>
          <Text
            numberOfLines={1}
            className="font-helvetica text-sm text-black/50"
          >
            Near {destination?.name ?? "your destination"}
          </Text>
          <View className="flex-row items-center gap-1.5">
            <Show>
              <Show.If isTrue={distance != null}>
                <Route size={14} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
                <Text
                  numberOfLines={1}
                  className="font-helvetica text-sm text-black/50"
                >
                  {distance != null && formatDistance(distance)}
                </Text>
              </Show.If>
            </Show>
            <Show>
              <Show.If isTrue={distance != null && speed != null}>
                <Text className="font-helvetica text-sm text-black/30">·</Text>
              </Show.If>
            </Show>
            <Show>
              <Show.If isTrue={speed != null}>
                <Gauge size={14} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
                <Text
                  numberOfLines={1}
                  className="font-helvetica text-sm text-black/50"
                >
                  {speed != null && formatSpeed(speed)}
                </Text>
              </Show.If>
            </Show>
          </View>
        </View>
      </View>
      {/* After End trip: Route again in its place, back to Directions. */}
      <Pressable
        onPress={ended ? onRouteAgain : onEnd}
        className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-brand-black active:opacity-80"
      >
        <Show>
          <Show.If isTrue={ended}>
            <Route size={18} color="#FFFFFF" strokeWidth={1.75} />
            <Text className="font-helvetica text-base text-brand-white">
              Route again
            </Text>
          </Show.If>
          <Show.Else>
            <CircleCheck size={18} color="#FFFFFF" strokeWidth={1.75} />
            <Text className="font-helvetica text-base text-brand-white">
              End trip
            </Text>
          </Show.Else>
        </Show>
      </Pressable>
      {/* Waiting at the pin: who's still on the way. */}
      <RoomIfIn />
    </View>
  );
}
