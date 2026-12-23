import { useCallback, useRef } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Closer than the normal 17 while following, to see the road around the user.
const FOLLOW_ZOOM = 18;
// One GPS update's worth, so each move ends as the next fix arrives and the
// camera glides on with the dot instead of stopping and starting.
const FOLLOW_DURATION = 1000;
// A little wider than following yourself, to see the streets around a friend.
const FRIEND_ZOOM = 17;

// What the trip map's camera does: centre on the user, fit a route on
// screen, and follow the user during a started trip.
export default function useTripCamera({ locateUser }) {
  const cameraRef = useRef(null);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  // Centre and zoom on the user once. Checks first that permission is still
  // given and the phone's location is on.
  const centerOnUser = useCallback(async () => {
    const lngLat = await locateUser();
    if (!lngLat) return;
    cameraRef.current?.easeTo({ center: lngLat, zoom: 17, duration: 400 });
  }, [locateUser]);

  // Zoom so all routes are visible above the sheet. `sheetHeight` is the
  // sheet's measured content (it already includes the home-bar space); the
  // extra 50 covers its drag handle plus a gap above it.
  const fitRoute = useCallback(
    (bounds, sheetHeight) => {
      cameraRef.current?.fitBounds(bounds, {
        padding: {
          top: insets.top + 50,
          bottom: sheetHeight + 50,
          left: 50,
          right: 80,
        },
        // North up again, e.g. after a trip turned the map.
        bearing: 0,
        duration: 800,
      });
    },
    [insets],
  );

  // Centre a just-dropped pin in the part of the map above the sheet, so the
  // sheet that opens for it doesn't cover it. Keeps the zoom and rotation.
  const showPin = useCallback(
    (lngLat, sheetHeight) => {
      cameraRef.current?.easeTo({
        center: lngLat,
        padding: {
          top: insets.top,
          bottom: sheetHeight + 50,
          left: 0,
          right: 0,
        },
        duration: 400,
      });
    },
    [insets],
  );

  // One step of following: move to the user and, when `course` is given,
  // turn the map so the way they travel points up the screen. The big top
  // padding puts the user low, just above the sheet, with the road ahead
  // filling the screen.
  const followUser = useCallback(
    (lngLat, course, sheetHeight) => {
      cameraRef.current?.easeTo({
        center: lngLat,
        zoom: FOLLOW_ZOOM,
        ...(course != null && { bearing: course }),
        padding: {
          top: windowHeight * 0.4,
          bottom: sheetHeight + 50,
          left: 0,
          right: 0,
        },
        duration: FOLLOW_DURATION,
        easing: "linear",
      });
    },
    [windowHeight],
  );

  // One step of following a friend: centre on them above the sheet, north
  // up. Their position comes about every second and their avatar glides
  // over 1 s, so the camera glides the same way and keeps them in place.
  const followFriendStep = useCallback(
    (lngLat, sheetHeight) => {
      cameraRef.current?.easeTo({
        center: lngLat,
        zoom: FRIEND_ZOOM,
        bearing: 0,
        padding: {
          top: insets.top,
          bottom: sheetHeight + 50,
          left: 0,
          right: 0,
        },
        duration: FOLLOW_DURATION,
        easing: "linear",
      });
    },
    [insets],
  );

  return {
    cameraRef,
    centerOnUser,
    fitRoute,
    showPin,
    followUser,
    followFriendStep,
  };
}
