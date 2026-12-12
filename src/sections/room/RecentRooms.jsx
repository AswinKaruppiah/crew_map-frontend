import { ChevronRight, UsersRound } from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import Show from "@/components/Show";
import useRecentRooms from "@/hooks/useRecentRooms";
import { formatDateTime } from "@/utils/format";

// The last rooms this phone created or joined (up to 10), newest first.
// Tapping one joins it again with its code; while it joins, a small loader
// replaces its arrow. `joining` is what's joining right now (a room code,
// "typed" for the Join button, or null) — any join disables the cards.
export default function RecentRooms({ onJoin, joining }) {
  const { rooms } = useRecentRooms();

  return (
    <Show>
      <Show.If isTrue={rooms.length > 0}>
        <Text className="mb-3 ml-1 font-helvetica text-xs text-black/50">
          Recent rooms
        </Text>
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
      </Show.If>
    </Show>
  );
}
