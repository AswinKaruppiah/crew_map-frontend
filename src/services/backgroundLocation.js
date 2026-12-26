import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { AppState, PermissionsAndroid, Platform } from "react-native";

const TASK = "trip-location";

// Who wants the fixes (LocationContext); each gets expo-location's coords.
const listeners = new Set();

// Whether the trip wants it running. Starting takes a moment; a stop that
// comes meanwhile is applied once the start finishes.
let wanted = false;

// Must run at the top level of a module (TaskManager's rule), so it's here
// and this file is imported from LocationContext at app start.
// Only while the app is off screen (in the background or the phone locked):
// on screen, the normal watch already sends the same fixes.
TaskManager.defineTask(TASK, ({ data, error }) => {
  if (error || AppState.currentState === "active") return;
  const latest = data?.locations?.at(-1);
  if (latest) listeners.forEach((listener) => listener(latest.coords));
});

// TaskManager remembers a started task across app restarts. A trip left
// running when the app was last closed would otherwise look "already
// started" on the next Start, skipping the setup below; no trip is running
// at app start, so stop it.
Location.hasStartedLocationUpdatesAsync(TASK)
  .then((running) => running && !wanted && Location.stopLocationUpdatesAsync(TASK))
  .catch(() => {});

// Keeps GPS going with the screen off or the app in the background, for a
// trip (and for friends in a room). Android shows a notification while it
// runs, as it requires. Must be started with the app on screen (Start trip
// is tapped in the app), so "while using the app" permission is enough.
export async function startBackgroundLocation() {
  wanted = true;
  try {
    // Notification permission is asked before this (Home, and the trip's
    // Start), never here: a dialog over the trip screen as it changes
    // breaks it.
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
    await Location.startLocationUpdatesAsync(TASK, {
      // The same as the on-screen watch: about one fix a second while moving, none when still.
      accuracy: Location.Accuracy.High,
      timeInterval: 1000,
      distanceInterval: 1,
      foregroundService: {
        notificationTitle: "Trip in progress",
        notificationBody: "CrewMap is keeping your location up to date.",
        // Closing the app from Recents ends it too.
        killServiceOnDestroy: true,
      },
    });
  } catch (error) {
    // Not allowed here (e.g. no permission): the trip still works while the
    // app is on screen.
    if (__DEV__) console.warn("Background location didn't start:", error);
  }
  // Stopped while it was starting.
  if (!wanted) await stopBackgroundLocation();
}

export async function stopBackgroundLocation() {
  wanted = false;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  } catch {
    // Already stopped.
  }
}

// Android 13+ hides an app's notifications, the trip one included, until the
// user allows them. Asked on Home's Start Trip (with location), and again on
// a trip's Start (before the screen changes) if still not allowed; if refused (or "don't ask again"),
// the location still keeps going, only the notification stays hidden.
export async function askToShowNotification() {
  if (Platform.OS !== "android" || Platform.Version < 33) return;
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (await PermissionsAndroid.check(permission)) return;
  await PermissionsAndroid.request(permission);
}

// Fixes from the background task. Returns a function that stops listening.
export function addBackgroundLocationListener(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
