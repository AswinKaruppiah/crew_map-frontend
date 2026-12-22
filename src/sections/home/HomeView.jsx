import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import logoWithBg from "@/assets/logo/logo-with-bg.png";

import useUserLocation from "@/hooks/useUserLocation";
import { askToShowNotification } from "@/services/backgroundLocation";

import GetStartedButton from "./GetStartedButton";
import HomeHero from "./HomeHero";
import HomeIntro from "./HomeIntro";

const TRIP_DELAY_MS = 2000;

export default function HomeView() {
  const { userLngLat, locating, locateUser } = useUserLocation();
  // True during the pause between finding the user and opening /trip.
  const [starting, setStarting] = useState(false);

  // Home only makes sure location works; the trip itself happens on /trip.
  const handleGetStarted = async () => {
    const alreadyFound = userLngLat !== null;
    const lngLat = await locateUser();
    if (!lngLat) return;
    // Right after location, so both questions come together here and not
    // in the middle of starting a trip. Its answer doesn't block anything.
    await askToShowNotification();

    if (alreadyFound) {
      router.replace("/trip");
      return;
    }

    // First time only: pause so the user sees their pin before the screen changes.
    setStarting(true);
    await new Promise((resolve) => setTimeout(resolve, TRIP_DELAY_MS));
    router.replace("/trip");
  };

  // Keep the spinner through the screen transition; reset when back on Home.
  useFocusEffect(
    useCallback(() => {
      setStarting(false);
    }, []),
  );

  return (
    <View className="flex-1">
      <HomeHero userLngLat={userLngLat} />
      {/* Sized to its content (the map takes the rest), so the button never
          gets pushed off-screen on short phones or large font settings. */}
      <View className="gap-6 px-5 pt-5">
        <HomeIntro />
        <View className="flex-row items-center gap-3">
          <GetStartedButton
            onPress={handleGetStarted}
            loading={locating || starting}
            loadingText={locating ? "Finding location…" : "Opening map…"}
          />
          {/* CrewMap logo in a circle, as tall as the button (h-16 = 64). */}
          <Image
            source={logoWithBg}
            style={{ width: 64, height: 64, borderRadius: 32 }}
            contentFit="cover"
            accessibilityLabel="CrewMap"
          />
        </View>
      </View>
    </View>
  );
}
