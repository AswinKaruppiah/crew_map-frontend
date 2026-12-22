import { ChevronRight, Copy, UsersRound } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";

import FriendAvatar from "@/components/FriendAvatar";
import Show from "@/components/Show";
import { friendStatusOf } from "@/constants/friendStatus";
import { useTrip } from "@/context/trip/TripContext";
import useAppToast from "@/hooks/useAppToast";
import useCreateRoom from "@/hooks/useCreateRoom";
import useFriendsList from "@/hooks/useFriendsList";
import { copyToClipboard } from "@/utils/clipboard";

import RoomCodeLoading from "./RoomCodeLoading";

// Avatars shown in the room bar before "+N".
const MAX_AVATARS = 3;
const AVATAR = 28;

// The room part of the trip sheet, kept to one row so the map has room. Not
// in a room: Create room (a skeleton while the code is made; a failure
// shows a toast and it can be tapped again). In a room: the room bar — tap
// it for the friends panel (everyone's details, Show all). Leave room is a
// map button, bottom-left.
export default function ShareWithFriends() {
  const { createRoom, code, isPending } = useCreateRoom();

  return (
    <Show>
      <Show.If isTrue={!!code}>
        <RoomBar code={code} />
      </Show.If>
      <Show.ElseIf isTrue={isPending}>
        <RoomCodeLoading />
      </Show.ElseIf>
      <Show.Else>
        <CreateRoom onPress={createRoom} />
      </Show.Else>
    </Show>
  );
}

function CreateRoom({ onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Create room"
      className="flex-row items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 active:opacity-70"
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-white">
        <UsersRound size={20} color="#000000" strokeWidth={1.75} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text
          numberOfLines={1}
          className="font-helvetica-medium text-base text-brand-black"
        >
          Create room
        </Text>
        <Text
          numberOfLines={1}
          className="font-helvetica text-sm text-black/50"
        >
          Friends join and head to this pin
        </Text>
      </View>
      <ChevronRight size={18} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
    </Pressable>
  );
}

// One row: the room code with Copy, the friends as stacked avatars with a
// status dot each (up to 3, then "+N"; "Invite friends" while it's just
// you), and ›. The whole row opens the friends panel; only Copy does its
// own thing.
function RoomBar({ code }) {
  const friends = useFriendsList();
  const { openFriends } = useTrip();
  const { toast } = useAppToast();
  const shown = friends.slice(0, MAX_AVATARS);
  const extra = friends.length - shown.length;

  return (
    <Pressable
      onPress={openFriends}
      accessibilityRole="button"
      accessibilityLabel={`Room ${code}, ${friends.length} friends. Open friends`}
      className="flex-row items-center gap-2 rounded-2xl bg-black/5 py-2 pr-3 pl-4 active:opacity-70"
    >
      <Text
        numberOfLines={1}
        className="font-helvetica-medium text-lg tracking-[2px] text-brand-black"
      >
        # {code}
      </Text>
      <Pressable
        onPress={() =>
          copyToClipboard(
            code,
            toast,
            "Room code copied",
            "Send it to your friends.",
          )
        }
        accessibilityRole="button"
        accessibilityLabel="Copy room code"
        hitSlop={8}
        className="h-8 w-8 items-center justify-center rounded-full bg-brand-white active:opacity-70"
      >
        <Copy size={15} color="#000000" strokeWidth={1.75} />
      </Pressable>

      <View className="flex-1 flex-row items-center justify-end">
        <Show>
          <Show.If isTrue={friends.length === 0}>
            <Text className="font-helvetica text-sm text-black/50">
              Invite friends
            </Text>
          </Show.If>
          <Show.Else>
            {shown.map((friend, index) => (
              <View
                key={friend.phone}
                style={{
                  marginLeft: index ? -8 : 0,
                  zIndex: MAX_AVATARS - index,
                }}
              >
                <FriendAvatar
                  initials={friend.initials}
                  offline={friend.offline}
                  arrived={friend.status === "arrived"}
                  size={AVATAR}
                  dot={friendStatusOf(friend).dot}
                />
              </View>
            ))}
            <Show>
              <Show.If isTrue={extra > 0}>
                <View
                  className="items-center justify-center rounded-full border-2 border-brand-white bg-black/10"
                  style={{ width: AVATAR, height: AVATAR, marginLeft: -8 }}
                >
                  <Text className="font-helvetica-medium text-[11px] text-brand-black">
                    +{extra}
                  </Text>
                </View>
              </Show.If>
            </Show>
          </Show.Else>
        </Show>
      </View>
      <ChevronRight size={18} color="rgba(0,0,0,0.45)" strokeWidth={1.75} />
    </Pressable>
  );
}
