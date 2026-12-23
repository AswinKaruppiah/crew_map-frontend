import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useRoom } from "@/context/room/RoomContext";
import useAppToast from "@/hooks/useAppToast";

import LeaveRoomConfirm from "../sheet/LeaveRoomConfirm";

// Leave room, floating bottom-left on the map (opposite the locate button)
// so it's always in reach while in a room. Asks first.
export default function LeaveRoomButton({ code }) {
  const { leaveRoom } = useRoom();
  const { toast } = useAppToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The dialog stays open showing "Leaving…" until the server answers (up
  // to 5 s). Couldn't reach the server: we've left here, but friends see us
  // offline instead of gone.
  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      if (await leaveRoom()) return;
      toast.show({
        variant: "warning",
        label: "Left the room",
        description: "No connection, so friends may still see you as offline.",
      });
    } catch {
      toast.show({
        variant: "danger",
        label: "Couldn't leave the room",
        description: "Something went wrong. Please try again.",
      });
    } finally {
      setLeaving(false);
      setConfirmOpen(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setConfirmOpen(true)}
        disabled={leaving}
        accessibilityRole="button"
        accessibilityLabel={`Leave room ${code}`}
        hitSlop={6}
        className="h-11 flex-row items-center gap-2 rounded-full border border-black/5 bg-white pr-4 pl-1.5 active:opacity-80"
        style={{ boxShadow: "0 4px 12px rgba(0, 0, 0, 0.18)" }}
      >
        {/* Door icon in a soft red circle, like the Leave room dialog. */}
        <View className="h-8 w-8 items-center justify-center rounded-full bg-red-50">
          <LogOut size={16} color="#DC2626" strokeWidth={2} />
        </View>
        <Text className="font-helvetica-medium text-sm text-red-600">
          Leave
        </Text>
      </Pressable>
      <LeaveRoomConfirm
        code={code}
        open={confirmOpen}
        setOpen={setConfirmOpen}
        onLeave={leave}
        leaving={leaving}
      />
    </>
  );
}
