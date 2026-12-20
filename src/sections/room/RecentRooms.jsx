import {
  ChevronRight,
  RotateCw,
  TriangleAlert,
  UsersRound,
  WifiOff,
} from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import Show from "@/components/Show";
import useActiveRooms from "@/hooks/useActiveRooms";
import { isNetworkError } from "@/services/rooms";
import { formatDateTime } from "@/utils/format";

// Placeholder cards while the first check runs (no more than fit).
const MAX_SKELETONS = 3;

// The last rooms this phone created or joined (up to 10), newest first,
// checked with the server so only rooms that still exist are offered.
// Tapping one joins it again with its code; while it joins, a small loader
// replaces its arrow. `joining` is what's joining right now (a room code,
// "typed" for the Join button, or null) — any join disables the cards.
export default function RecentRooms({ onJoin, joining }) {
  const { rooms, isEmpty, isLoading, isError, isFetching, error, refetch } =
    useActiveRooms();

  return (
    <>
      <Text className="mb-3 ml-1 font-helvetica text-xs text-black/50">
        Recent rooms
      </Text>
      <Show>
        <Show.If isTrue={isEmpty}>
          <NoRooms />
        </Show.If>
        <Show.ElseIf isTrue={isLoading}>
          <RoomsLoading count={Math.min(rooms.length, MAX_SKELETONS)} />
        </Show.ElseIf>
        <Show.ElseIf isTrue={isError}>
          <RoomsError
            error={error}
            retrying={isFetching}
            onRetry={() => refetch()}
          />
        </Show.ElseIf>
        <Show.Else>
          <RoomList rooms={rooms} onJoin={onJoin} joining={joining} />
        </Show.Else>
      </Show>
    </>
  );
}

function RoomList({ rooms, onJoin, joining }) {
  return (
    <ScrollView
      contentContainerClassName="gap-2 pb-4"
      showsVerticalScrollIndicator={false}
    >
      {/* Keyed by position, not code: joining moves a room to the top
          while this screen is still showing, and Android's renderer
          crashed moving the native cards ("child already has a
          parent"). By position, each card just updates its text. */}
      {rooms.map((room, index) => (
        <Pressable
          key={index}
          onPress={() => onJoin(room.code)}
          disabled={!!joining}
          accessibilityRole="button"
          accessibilityLabel={`Join room ${room.code}`}
          accessibilityState={{ busy: joining === room.code }}
          className="flex-row items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 active:opacity-70"
        >
          <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-white">
            <UsersRound size={18} color="#000000" strokeWidth={1.75} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text
              numberOfLines={1}
              className="font-helvetica-medium text-base text-brand-black"
            >
              Room {room.code}
            </Text>
            <Text
              numberOfLines={1}
              className="font-helvetica text-sm text-black/50"
            >
              {formatDateTime(room.joinedAt)}
            </Text>
          </View>
          <Show>
            <Show.If isTrue={joining === room.code}>
              <ActivityIndicator size="small" color="rgba(0,0,0,0.45)" />
            </Show.If>
            <Show.Else>
              <ChevronRight
                size={18}
                color="rgba(0,0,0,0.45)"
                strokeWidth={1.75}
              />
            </Show.Else>
          </Show>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// Same size as a room card, so the list doesn't jump when it loads.
function RoomsLoading({ count }) {
  return (
    <View
      className="gap-2"
      accessibilityLabel="Checking your recent rooms"
      accessibilityState={{ busy: true }}
    >
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className="flex-row items-center gap-3 rounded-2xl bg-black/5 px-4 py-3"
        >
          <View className="h-10 w-10 rounded-full bg-black/5" />
          <View className="flex-1 gap-2">
            <View className="h-3.5 w-24 rounded-full bg-black/5" />
            <View className="h-3 w-32 rounded-full bg-black/5" />
          </View>
        </View>
      ))}
    </View>
  );
}

function RoomsNotice({
  Icon,
  iconColor,
  badgeClassName,
  title,
  message,
  children,
}) {
  return (
    <View className="items-center gap-3 px-4 py-5">
      <View
        className={`h-12 w-12 items-center justify-center rounded-full ${badgeClassName}`}
      >
        <Icon size={22} color={iconColor} strokeWidth={1.75} />
      </View>
      <View className="items-center gap-1">
        <Text className="text-center font-helvetica-medium text-base text-brand-black">
          {title}
        </Text>
        <Text className="text-center font-helvetica text-sm leading-5 text-black/50">
          {message}
        </Text>
      </View>
      {children}
    </View>
  );
}

function NoRooms() {
  return (
    <RoomsNotice
      Icon={UsersRound}
      iconColor="rgba(0,0,0,0.6)"
      badgeClassName="bg-brand-gray"
      title="No recent rooms"
      message="Rooms you join show up here. Rooms close after 24 h with no activity."
    />
  );
}

// Shown when checking saved rooms fails: an icon, message and Try again.
function RoomsError({ error, retrying, onRetry }) {
  const network = isNetworkError(error);

  return (
    <RoomsNotice
      Icon={network ? WifiOff : TriangleAlert}
      iconColor="#DC2626"
      badgeClassName="bg-red-50"
      title={network ? "No internet connection" : "Couldn't check your rooms"}
      message={
        network
          ? "Check your connection and try again."
          : "Something went wrong. Please try again."
      }
    >
      <Pressable
        onPress={onRetry}
        disabled={retrying}
        accessibilityRole="button"
        accessibilityState={{ busy: retrying }}
        className={`mt-1 h-9 flex-row items-center gap-1.5 rounded-full bg-red-50 px-4 active:opacity-70 ${
          retrying ? "opacity-60" : ""
        }`}
      >
        <RotateCw size={14} color="#DC2626" strokeWidth={2} />
        <Text className="font-helvetica-medium text-sm text-red-600">
          <Show>
            <Show.If isTrue={retrying}>Trying…</Show.If>
            <Show.Else>Try again</Show.Else>
          </Show>
        </Text>
      </Pressable>
    </RoomsNotice>
  );
}
