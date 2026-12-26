import * as Location from "expo-location";
import { createContext, useCallback, useMemo, useState } from "react";
import { Linking, Platform, ToastAndroid } from "react-native";

import useAppToast from "@/hooks/useAppToast";
import { addBackgroundLocationListener } from "@/services/backgroundLocation";
import { bearingDegrees, distanceMeters } from "@/utils/geo";

export const LocationContext = createContext(null);

// Below this speed (m/s, ~5 km/h) GPS direction isn't reliable.
const MIN_COURSE_SPEED = 1.4;
// Slower than that, the direction is taken from the user's own movement once
// they've gone this far — well past the few meters GPS wanders when still.
const COURSE_FROM_MOVE_METERS = 10;
// No GPS fix for this long counts as stopped. Fixes only come after moving
// 1 m (distanceInterval), so standing still sends none and the last speed,
// from slowing down, would otherwise stay on screen.
const STOPPED_AFTER_MS = 3000;
// Only watched below this speed (m/s, 10 km/h): stopping always slows down
// through it first, and faster than it fixes keep coming anyway.
const SLOW_SPEED = 10 / 3.6;

// True if the location permission is precise, not approximate.
function isPrecise(permission) {
  if (Platform.OS === "ios") return permission.ios?.accuracy === "full";
  if (Platform.OS === "android") return permission.android?.accuracy === "fine";
  return true;
}

// Holds the user's location for the whole app, so every screen shares it.
// Asks for location only when locateUser is called (e.g. on "Start Trip").
export function LocationProvider({ children }) {
  // [longitude, latitude] of the user, once found.
  const [userLngLat, setUserLngLat] = useState(null);
  // Direction of travel from GPS, in degrees from north; null until known.
  // Only trusted while moving: when slow or stopped it jumps around, so the
  // last good one is kept.
  const [userCourse, setUserCourse] = useState(null);
  // Speed from GPS in m/s; null when the phone doesn't know it.
  const [userSpeed, setUserSpeed] = useState(null);
  // True while waiting on the GPS fix, which can take a few seconds.
  const [locating, setLocating] = useState(false);
  const { toast } = useAppToast();

  // Keeps userLngLat live as the user moves. Returns a function that stops it,
  // so a screen can use it directly as its effect: useEffect(() => watchUser(), []).
  const watchUser = useCallback(() => {
    let subscription = null;
    let stopped = false;
    // Where the user was when the direction was last set; slow movement is
    // measured from here.
    let anchor = null;
    // Sets the speed to 0 once fixes stop coming (see STOPPED_AFTER_MS).
    let stoppedTimer = null;

    const handleFix = (coords) => {
      const here = [coords.longitude, coords.latitude];
      setUserLngLat(here);
      setUserSpeed(
        coords.speed != null && coords.speed >= 0 ? coords.speed : null,
      );
      clearTimeout(stoppedTimer);
      if (coords.speed != null && coords.speed < SLOW_SPEED) {
        stoppedTimer = setTimeout(() => setUserSpeed(0), STOPPED_AFTER_MS);
      }
      // speed / heading are null or -1 when the phone doesn't know them.
      if (coords.speed >= MIN_COURSE_SPEED && coords.heading >= 0) {
        // Fast enough: the phone's own direction is good.
        setUserCourse(coords.heading);
        anchor = here;
      } else if (!anchor) {
        anchor = here;
      } else if (distanceMeters(anchor, here) >= COURSE_FROM_MOVE_METERS) {
        // Slow, but moved far enough: point from where they were to here.
        // Standing still never gets here, so the last direction stays.
        setUserCourse(bearingDegrees(anchor, here));
        anchor = here;
      }
    };

    Location.watchPositionAsync(
      // Real-time: about one fix a second while moving, none when still.
      // Android needs both 1 s and 1 m; iOS ignores timeInterval and uses only the 1 m.
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 1000,
        distanceInterval: 1,
      },
      ({ coords }) => handleFix(coords),
    )
      .then((sub) => {
        // The screen may have closed before watching started.
        if (stopped) sub.remove();
        else subscription = sub;
      })
      .catch(() => {});

    // This watch pauses when the app leaves the screen. During a trip the
    // background task (see backgroundLocation) sends fixes then instead.
    const stopBackground = addBackgroundLocationListener(handleFix);

    return () => {
      stopped = true;
      clearTimeout(stoppedTimer);
      subscription?.remove();
      stopBackground();
    };
  }, []);

  // Resolves to [longitude, latitude], or null if location isn't available.
  const locateUser = useCallback(async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      if (permission.canAskAgain) {
        // Android's own small message at the bottom, like "Copied".
        ToastAndroid.show(
          "A trip can't start without your location.",
          ToastAndroid.LONG,
        );
      } else {
        // "Don't ask again" was picked — only Settings can grant it now.
        toast.show({
          variant: "danger",
          label: "Location is off",
          description:
            "Allow location for this app in Settings to start a trip.",
          actionLabel: "Settings",
          onActionPress: ({ hide }) => {
            hide();
            Linking.openSettings();
          },
        });
      }
      return null;
    }

    if (!isPrecise(permission)) {
      setUserLngLat(null);
      toast.show({
        variant: "warning",
        label: "Precise location needed",
        description:
          'Turn on "Use precise location" in Settings to start a trip.',
        actionLabel: "Settings",
        onActionPress: ({ hide }) => {
          hide();
          Linking.openSettings();
        },
      });
      return null;
    }

    if (!(await Location.hasServicesEnabledAsync())) {
      if (Platform.OS === "android") {
        try {
          // Shows Android's in-app "Turn on location?" dialog.
          await Location.enableNetworkProviderAsync();
        } catch {
          ToastAndroid.show(
            "Turn on location to start a trip.",
            ToastAndroid.LONG,
          );
          return null;
        }
      } else {
        toast.show({
          variant: "warning",
          label: "Location Services are off",
          description: "Turn on Location Services in Settings to start a trip.",
        });
        return null;
      }
    }

    // Already found once — the checks above confirm it still works, so no
    // need to wait on the GPS again.
    if (userLngLat) return userLngLat;

    setLocating(true);
    try {
      // The phone's cached position is instant; a fresh GPS fix can take seconds.
      // Use the cache only if it's recent and close enough. An old one may be
      // from somewhere the user has since left (e.g. another city).
      const { coords } =
        (await Location.getLastKnownPositionAsync({
          maxAge: 60_000,
          requiredAccuracy: 100,
        })) ?? (await Location.getCurrentPositionAsync());
      const lngLat = [coords.longitude, coords.latitude];
      setUserLngLat(lngLat);
      return lngLat;
    } catch {
      ToastAndroid.show(
        "Couldn't find you. Please try again in a moment.",
        ToastAndroid.LONG,
      );
      return null;
    } finally {
      setLocating(false);
    }
  }, [userLngLat, toast]);

  // Stable value, so consumers re-render only when something in it changes.
  const value = useMemo(
    () => ({
      userLngLat,
      userCourse,
      userSpeed,
      locating,
      locateUser,
      watchUser,
    }),
    [userLngLat, userCourse, userSpeed, locating, locateUser, watchUser],
  );

  return (
    <LocationContext.Provider value={value}>
      {children}
    </LocationContext.Provider>
  );
}
