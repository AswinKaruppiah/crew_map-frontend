import { LocateFixed, Phone } from "lucide-react-native";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";

import FriendAvatar from "@/components/FriendAvatar";
import Show from "@/components/Show";
import { friendStatusOf } from "@/constants/friendStatus";
import { TRAVEL_MODES } from "@/constants/travelModes";
import { useTrip } from "@/context/trip/TripContext";
import useAppToast from "@/hooks/useAppToast";
import useFriends from "@/hooks/useFriends";
import useFriendsList from "@/hooks/useFriendsList";
import { formatDistance, formatDuration, formatSpeed } from "@/utils/format";

const ROW_HEIGHT = 56;

// Opens the phone's dialer with the number filled in (the user still taps
// call there). The number is the one they saved on their Profile tab.
async function callFriend(friend, toast) {
  try {
    await Linking.openURL(`tel:${friend.phone}`);
  } catch {
    toast.show({
      variant: "danger",
      label: "Couldn't open the dialer",
      description: `Call ${friend.name} on ${friend.phone}.`,
    });
  }
}

// Everyone else in the room, in the friends panel: avatar, name, travel
// mode, status, their phone number with a call button, and once they've
// started the distance and time left (plus
// speed while on the way). Shows a friend as soon as they join. Fills the
// space it's given and scrolls past that. Tapping one who has a position
// fits them and their route still ahead (as drawn on the map) on screen,
// then calls `onPicked` (the panel closes, so the map shows).
export default function FriendsList({ onPicked }) {
  const friends = useFriendsList();
  const onMap = useFriends();
  const { fitOnMap, followFriend } = useTrip();

  const fitFriend = (friend) => {
    const drawn = onMap.find((f) => f.phone === friend.phone);
    const points = [friend.lngLat];
    if (drawn?.ahead) points.push(...drawn.ahead);
    fitOnMap(points);
    onPicked?.();
  };

  // Follow: the camera keeps on them (the panel closes, so the map shows).
  const follow = (friend) => {
    followFriend(friend.phone);
    onPicked?.();
  };

  return (
    <Show>
      <Show.If isTrue={friends.length === 0}>
        <Text className="ml-1 font-helvetica text-sm text-black/40">
          No one else yet. Share the room code to invite friends.
        </Text>
      </Show.If>
      <Show.Else>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          {friends.map((friend) => (
            <FriendRow
              key={friend.phone}
              friend={friend}
              onPress={friend.lngLat ? () => fitFriend(friend) : null}
              onFollow={friend.lngLat ? () => follow(friend) : null}
            />
          ))}
        </ScrollView>
      </Show.Else>
    </Show>
  );
}

// "1.7 km · 4 min · 32 km/h" on the way, "850 m · 2 min" when stopped,
// "At the pin" when arrived, nothing before they start. Offline: where they
// were when last seen, without the speed (no longer live).
function details({ status, remaining, speed, offline }) {
  if (status === "arrived") return "At the pin";
  if (!remaining) return null;
  const left = `${formatDistance(remaining.distance)} · ${formatDuration(remaining.duration)}`;
  if (offline) return `Last seen ${left} away`;
  if (status === "driving" && speed != null) {
    return `${left} · ${formatSpeed(speed)}`;
  }
  return left;
}

function ModeIcon({ Icon }) {
  return <Icon size={14} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />;
}

function FriendRow({ friend, onPress, onFollow }) {
  const { toast } = useAppToast();
  const { label, dot } = friendStatusOf(friend);
  const info = details(friend);
  // How they travel (car / cycle / walk), as in the mode picker.
  const mode = TRAVEL_MODES.find(({ id }) => id === friend.mode);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${friend.name}, ${mode ? `${mode.label}, ` : ""}${label}`}
      className="flex-row items-start gap-3 rounded-2xl px-1 py-2.5 active:bg-black/5"
      style={{ minHeight: ROW_HEIGHT }}
    >
      <FriendAvatar
        initials={friend.initials}
        offline={friend.offline}
        arrived={friend.status === "arrived"}
        dot={dot}
      />
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            className="shrink font-helvetica-medium text-base text-brand-black"
          >
            {friend.name}
          </Text>
          <Text className="font-helvetica text-xs text-black/50">{label}</Text>
        </View>
        {/* Their travel mode's icon, then the numbers. */}
        <Show>
          <Show.If isTrue={!!info || !!mode}>
            <View className="flex-row items-center gap-1.5">
              <Show>
                <Show.If isTrue={!!mode}>
                  <ModeIcon Icon={mode?.Icon} />
                </Show.If>
              </Show>
              <Text
                numberOfLines={1}
                className="flex-1 font-helvetica text-sm text-black/50"
              >
                {info}
              </Text>
            </View>
          </Show.If>
        </Show>
        {/* Under the details: the number as a call pill (calling doesn't
            move the map) and Follow beside it, once they're on the map. */}
        <View className="mt-2 flex-row gap-2">
          <Pressable
            onPress={() => callFriend(friend, toast)}
            accessibilityRole="button"
            accessibilityLabel={`Call ${friend.name}, ${friend.phone}`}
            hitSlop={4}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-full border border-brand-black bg-transparent px-3.5 py-2 active:bg-black/5"
          >
            <Phone size={15} color="#000000" strokeWidth={2} />
            <Text
              numberOfLines={1}
              className="shrink font-helvetica-medium text-sm text-brand-black"
            >
              {friend.phone}
            </Text>
          </Pressable>
          <Show>
            <Show.If isTrue={!!onFollow}>
              <Pressable
                onPress={onFollow}
                accessibilityRole="button"
                accessibilityLabel={`Follow ${friend.name} on the map`}
                hitSlop={4}
                className="flex-row items-center justify-center gap-1.5 rounded-full bg-brand-black px-3.5 py-2 active:opacity-80"
              >
                <LocateFixed size={15} color="#FFFFFF" strokeWidth={2} />
                <Text className="font-helvetica-medium text-sm text-brand-white">
                  Follow
                </Text>
              </Pressable>
            </Show.If>
          </Show>
        </View>
      </View>
    </Pressable>
  );
}
