import { Dialog } from "heroui-native";
import { LogOut, UsersRound } from "lucide-react-native";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import Show from "@/components/Show";

// "Leave room?" dialog, opened from Leave on the room code row. Leaving
// removes this phone from the room for everyone; the trip itself goes on.
// While leaving, it stays open with "Leaving…" and can't be dismissed.
export default function LeaveRoomConfirm({
  code,
  open,
  setOpen,
  onLeave,
  leaving,
}) {
  return (
    <Dialog isOpen={open} onOpenChange={(next) => !leaving && setOpen(next)}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content className="mx-2 items-center rounded-[32px] bg-brand-white px-6 pt-8 pb-6">
          {/* Door icon in a soft red circle. */}
          <View
            className="items-center justify-center bg-red-50"
            style={{ width: 72, height: 72, borderRadius: 36 }}
          >
            <LogOut size={30} color="#DC2626" strokeWidth={1.75} />
          </View>

          <Dialog.Title className="mt-5 text-center font-helvetica-medium text-2xl text-brand-black">
            Leave room {code}?
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-center font-helvetica text-base leading-6 text-black/50">
            Your friends will stop seeing you. Your trip keeps going.
          </Dialog.Description>

          <View className="mt-8 w-full gap-3">
            <Pressable
              onPress={() => setOpen(false)}
              disabled={leaving}
              className={`h-14 w-full flex-row items-center justify-center gap-2 rounded-full bg-brand-black active:opacity-80 ${leaving ? "opacity-40" : ""}`}
            >
              <UsersRound size={20} color="#FFFFFF" strokeWidth={1.75} />
              <Text className="font-helvetica text-base text-brand-white">
                Stay in the room
              </Text>
            </Pressable>
            <Pressable
              onPress={onLeave}
              disabled={leaving}
              className="h-14 w-full flex-row items-center justify-center gap-2 rounded-full bg-red-50 active:opacity-80"
            >
              <Show>
                <Show.If isTrue={leaving}>
                  <ActivityIndicator color="#DC2626" />
                  <Text className="font-helvetica text-base text-red-600">
                    Leaving…
                  </Text>
                </Show.If>
                <Show.Else>
                  <LogOut size={20} color="#DC2626" strokeWidth={1.75} />
                  <Text className="font-helvetica text-base text-red-600">
                    Leave room
                  </Text>
                </Show.Else>
              </Show>
            </Pressable>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
