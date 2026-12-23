import { router, useLocalSearchParams } from "expo-router";
import { Phone, User } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import useProfile from "@/hooks/useProfile";

import ProfileField from "./ProfileField";
import ProfileHeader from "./ProfileHeader";

// Digits only, with an optional + at the start for the country code.
const PHONE_PATTERN = /^\+?\d*$/;
// Longest display name, in characters.
const NAME_MAX_LENGTH = 30;
// Longest phone number, in characters. Real ones are at most 15 digits plus
// the +; a little room over that.
const PHONE_MAX_LENGTH = 20;

// The Profile tab: display name and phone number boxes, with Save at the
// bottom, which stores them on the phone.
export default function ProfileView() {
  // The boxes start with what's stored on the phone.
  const { profile: saved, saveProfile } = useProfile();
  // Where Save goes back to: `returnTo` if a screen passed one (e.g. Room,
  // when joining needs a profile), else the trip screen.
  const { returnTo } = useLocalSearchParams();
  const backTo =
    typeof returnTo === "string" && returnTo.startsWith("/")
      ? returnTo
      : "/trip";
  const [name, setName] = useState(saved.name);
  const [phone, setPhone] = useState(saved.phone);
  const phoneError = PHONE_PATTERN.test(phone) ? null : "Use only numbers";

  // Save only when both are filled in, something changed and there's no
  // error.
  const filled = name.trim() !== "" && phone !== "";
  const changed = name !== saved.name || phone !== saved.phone;
  const canSave = filled && changed && !phoneError;

  return (
    <View className="flex-1 bg-brand-white px-6 pt-safe">
      <ProfileHeader />

      <View className="mt-12 gap-6">
        <ProfileField
          label="Display name"
          Icon={User}
          placeholder="Enter your display name"
          value={name}
          autoComplete="name"
          textContentType="name"
          onChangeText={setName}
          maxLength={NAME_MAX_LENGTH}
        />
        <ProfileField
          label="Phone number"
          Icon={Phone}
          placeholder="9876543210"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          value={phone}
          onChangeText={setPhone}
          maxLength={PHONE_MAX_LENGTH}
          error={phoneError}
        />
      </View>

      {/* Pushes Save to the bottom, just above the tab bar. */}
      <View className="flex-1" />

      <Pressable
        disabled={!canSave}
        // Saved: back to the screen that sent the user here (`returnTo`),
        // or the trip screen open below.
        onPress={() => {
          if (saveProfile({ name, phone })) router.dismissTo(backTo);
        }}
        className={`mb-12 h-14 items-center justify-center rounded-full bg-brand-black active:opacity-80 ${
          canSave ? "" : "opacity-30"
        }`}
      >
        <Text className="font-helvetica-medium text-lg text-brand-white">
          Save
        </Text>
      </Pressable>
    </View>
  );
}
