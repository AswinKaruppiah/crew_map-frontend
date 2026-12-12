import { router } from "expo-router";
import { Hash } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { useRoom } from "@/context/room/RoomContext";
import useAppToast from "@/hooks/useAppToast";
import useProfile from "@/hooks/useProfile";
import ProfileField from "@/sections/profile/ProfileField";
import RecentRooms from "./RecentRooms";

// Room codes are 6 digits (see the backend's generateCode).
const CODE_LENGTH = 6;

// The Room tab: only for joining — a box for the room code with Join at the
// bottom, and the recent rooms. Joining opens the trip screen with the
// room's pin; the room itself (code, Leave) is shown there.
export default function RoomView() {
  return (
    <View className="flex-1 bg-brand-white px-6 pt-safe">
      <JoinRoom />
    </View>
  );
}

function JoinRoom() {
  const { joinRoom } = useRoom();
  const { profile, hasProfile } = useProfile();
  const { toast } = useAppToast();
  const [code, setCode] = useState("");
  // What's joining: "typed" (the Join button), a recent room's code, or null.
  const [joining, setJoining] = useState(null);

  const canJoin = code.length === CODE_LENGTH && !joining;

  // Join with the typed code, or a recent room's code. `from` says which,
  // so the loader shows on that button or card.
  const join = async (roomCode, from) => {
    // Members are known by name and phone: fill in the profile first.
    if (!hasProfile) {
      toast.show({
        variant: "warning",
        label: "Complete your profile",
        description: "Add your name and phone number to join a room.",
      });
      // After Save, come back here instead of the trip screen.
      router.push({ pathname: "/profile", params: { returnTo: "/room" } });
      return;
    }
    setJoining(from);
    try {
      await joinRoom({ code: roomCode, ...profile });
    } catch (error) {
      toast.show({
        variant: "danger",
        label: "Couldn't join room",
        description: error.message,
      });
      setJoining(null);
      return;
    }
    // Joined: the trip screen (below this one) takes the room's pin. Same
    // for a typed code and a recent room's card.
    setJoining(null);
    setCode("");
    toast.show({
      variant: "success",
      label: `You joined room ${roomCode}`,
      description: "Your friends can see you now.",
    });
    router.dismissTo("/trip");
  };

  return (
    <>
      <View className="mt-12 gap-2">
        <Text className="font-helvetica-medium text-4xl text-brand-black">
          Join a room
        </Text>
        <Text className="font-helvetica text-sm text-black/50">
          Enter the 6-digit code from your friend
        </Text>
      </View>

      <View className="mt-12">
        <ProfileField
          label="Room code"
          Icon={Hash}
          placeholder="042040"
          keyboardType="number-pad"
          maxLength={CODE_LENGTH}
          value={code}
          // Digits only, even if something else is pasted in.
          onChangeText={(text) => setCode(text.replace(/\D/g, ""))}
        />
      </View>

      {/* Fills the space down to Join, just above the tab bar. */}
      <View className="mt-8 flex-1">
        <RecentRooms
          onJoin={(roomCode) => join(roomCode, roomCode)}
          joining={joining}
        />
      </View>

      <Pressable
        onPress={() => join(code, "typed")}
        disabled={!canJoin}
        accessibilityState={{ disabled: !canJoin, busy: joining === "typed" }}
        className={`mb-12 h-14 items-center justify-center rounded-full bg-brand-black active:opacity-80 ${
          canJoin ? "" : "opacity-30"
        }`}
      >
        <Text className="font-helvetica-medium text-lg text-brand-white">
          {joining === "typed" ? "Joining…" : "Join"}
        </Text>
      </Pressable>
    </>
  );
}
