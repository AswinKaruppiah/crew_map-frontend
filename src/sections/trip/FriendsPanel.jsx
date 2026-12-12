import { Portal } from "heroui-native/portal";
import { Copy, LogOut, ScanSearch, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import Show from "@/components/Show";
import { useRoom } from "@/context/room/RoomContext";
import { TripPortalBridge, useTrip } from "@/context/trip/TripContext";
import useAppToast from "@/hooks/useAppToast";
import useFitAllFriends from "@/hooks/useFitAllFriends";
import useFriendsList from "@/hooks/useFriendsList";
import { copyToClipboard } from "@/utils/clipboard";

import FriendsList from "./sheet/FriendsList";
import LeaveRoomConfirm from "./sheet/LeaveRoomConfirm";

// Share of the screen width; the rest shows the map, dimmed.
const WIDTH_SHARE = 0.8;
const SLIDE_MS = 250;

// The friends side panel: slides in from the right over the map and the
// sheet when the room bar is tapped. Everyone's details at once (the room
// code, each friend's status, mode, distance and time), Show all, and Leave
// room. Closes with ✕, a tap on the dimmed map, Android back, or after
// picking a friend / Show all (the map then shows the result).
//
// Drawn through HeroUI's portal so it sits above the bottom sheet (portals
// are drawn in the order they open). Mounted only while open or closing, so
// it always opens on top.
export default function FriendsPanel() {
  const trip = useTrip();
  const { friendsOpen, closeFriends } = trip;
  const { session } = useRoom();
  const open = friendsOpen && !!session;

  // Stays mounted while the close animation plays.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  const { width } = useWindowDimensions();
  const panelWidth = Math.round(width * WIDTH_SHARE);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!mounted) return;
    progress.set(withTiming(open ? 1 : 0, { duration: SLIDE_MS }));
    if (open) return;
    const timer = setTimeout(() => setMounted(false), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open, mounted, progress]);

  // Left the room (or it's gone): forget it was open.
  useEffect(() => {
    if (friendsOpen && !session) closeFriends();
  }, [friendsOpen, session, closeFriends]);

  // Android back closes the panel first.
  useEffect(() => {
    if (!open) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        closeFriends();
        return true;
      },
    );
    return () => subscription.remove();
  }, [open, closeFriends]);

  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - progress.get()) * panelWidth }],
  }));

  if (!mounted) return null;

  return (
    <Portal name="friends-panel">
      {/* The portal draws outside TripProvider; pass the trip state in. */}
      <TripPortalBridge value={trip}>
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeFriends}
              accessibilityRole="button"
              accessibilityLabel="Close friends"
            />
          </Animated.View>
          <Animated.View
            style={[styles.panel, { width: panelWidth }, panelStyle]}
          >
            {/* Styling classes on a plain View; the animated one only moves. */}
            <View className="flex-1 rounded-l-[32px] bg-brand-white px-5 pt-safe-offset-4 pb-safe-offset-4">
              <PanelContent code={session?.code} onClose={closeFriends} />
            </View>
          </Animated.View>
        </View>
      </TripPortalBridge>
    </Portal>
  );
}

function PanelContent({ code, onClose }) {
  const friends = useFriendsList();
  const { canFit, fitAll } = useFitAllFriends();
  const { leaveRoom } = useRoom();
  const { toast } = useAppToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Couldn't reach the server: we've left here, but friends see us offline
  // instead of gone.
  const leave = async () => {
    onClose();
    if (await leaveRoom()) return;
    toast.show({
      variant: "warning",
      label: "Left the room",
      description: "No connection, so friends may still see you as offline.",
    });
  };

  return (
    <View className="flex-1 gap-5">
      {/* Room code with Copy, and ✕. */}
      <View className="flex-row items-center gap-2">
        <View className="flex-1 gap-0.5">
          <Text className="font-helvetica text-xs text-black/50">
            Room code · share it with friends
          </Text>
          <Text
            numberOfLines={1}
            accessibilityLabel={`Room code ${code}`}
            className="font-helvetica-medium text-2xl tracking-[4px] text-brand-black"
          >
            {code}
          </Text>
        </View>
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
          className="h-10 w-10 items-center justify-center rounded-full bg-black/5 active:opacity-70"
        >
          <Copy size={18} color="#000000" strokeWidth={1.75} />
        </Pressable>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close friends"
          hitSlop={8}
          className="h-10 w-10 items-center justify-center rounded-full bg-black/5 active:opacity-70"
        >
          <X size={18} color="#000000" strokeWidth={2} />
        </Pressable>
      </View>

      {/* Friends · n, with Show all once someone is on the map. */}
      <View className="flex-row items-center justify-between">
        <Text className="font-helvetica-medium text-base text-brand-black">
          Friends{friends.length ? ` · ${friends.length}` : ""}
        </Text>
        <Show>
          <Show.If isTrue={canFit}>
            <Pressable
              onPress={() => {
                fitAll();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Show all friends on map"
              hitSlop={8}
              className="flex-row items-center gap-1.5 rounded-full bg-black/5 px-3 py-1.5 active:opacity-70"
            >
              <ScanSearch size={15} color="#000000" strokeWidth={1.75} />
              <Text className="font-helvetica text-sm text-brand-black">
                Show all
              </Text>
            </Pressable>
          </Show.If>
        </Show>
      </View>

      <View className="flex-1">
        <FriendsList onPicked={onClose} />
      </View>

      <Pressable
        onPress={() => setConfirmOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Leave room"
        className="h-12 flex-row items-center justify-center gap-2 rounded-full bg-red-50 active:opacity-80"
      >
        <LogOut size={18} color="#DC2626" strokeWidth={1.75} />
        <Text className="font-helvetica text-base text-red-600">
          Leave room
        </Text>
      </Pressable>
      <LeaveRoomConfirm
        code={code}
        open={confirmOpen}
        setOpen={setConfirmOpen}
        onLeave={leave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: "rgba(0,0,0,0.3)" },
  panel: { position: "absolute", top: 0, right: 0, bottom: 0 },
});
