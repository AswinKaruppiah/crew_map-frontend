import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useSharedValue } from "react-native-reanimated";

import { DEFAULT_CENTER } from "@/constants/map";
import { DEFAULT_TRAVEL_MODE } from "@/constants/travelModes";
import { useRoom } from "@/context/room/RoomContext";
import useAppToast from "@/hooks/useAppToast";
import useArrival from "@/hooks/useArrival";
import useHistory from "@/hooks/useHistory";
import useLeftRoute from "@/hooks/useLeftRoute";
import useRecentRooms from "@/hooks/useRecentRooms";
import useRoute from "@/hooks/useRoute";
import useRouteProgress from "@/hooks/useRouteProgress";
import useTripCamera from "@/hooks/useTripCamera";
import useUserLocation from "@/hooks/useUserLocation";
import {
  askToShowNotification,
  startBackgroundLocation,
  stopBackgroundLocation,
} from "@/services/backgroundLocation";
import { boundsOf } from "@/utils/geo";

const TripContext = createContext(null);

// Two [lng, lat] points are the same place (either may be missing).
const sameLngLat = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

// Everything the trip screen shares between the map, the map buttons and the
// sheet. Lives only while the trip screen is open, so it starts fresh each
// time. Read it with useTrip().
export function TripProvider({ children }) {
  const { userLngLat, userCourse, userSpeed, locateUser, watchUser } =
    useUserLocation();
  const {
    cameraRef,
    centerOnUser,
    fitRoute,
    showPin,
    followUser,
    followFriendStep,
  } = useTripCamera({
    locateUser,
  });

  // Live location while this screen is open; GPS stops when it closes.
  useEffect(() => watchUser(), [watchUser]);

  // Where the map opens — read once so later GPS updates don't touch the map.
  const [initialCenter] = useState(() => userLngLat ?? DEFAULT_CENTER);

  // Satellite photos (default) or the street map.
  const [satellite, setSatellite] = useState(true);
  const toggleSatellite = useCallback(() => setSatellite((on) => !on), []);
  const showStreetMap = useCallback(() => setSatellite(false), []);

  // { name, address, lngLat } of where the user wants to go.
  const [destination, setDestination] = useState(null);

  // In a room, everyone goes to the room's pin: it can't be replaced or
  // cleared until the user leaves the room.
  const { room, session } = useRoom();
  const pinLocked = !!session;

  // How the user travels: an ORS profile like "driving-car".
  const [mode, setMode] = useState(DEFAULT_TRAVEL_MODE);

  // Each Start goes into the History tab's list.
  const { addTrip } = useHistory();
  // Saved rooms: End trip marks the room arrived, Route again clears it.
  const { rooms, setArrived } = useRecentRooms();

  // True once Start is tapped; Stop or a cleared pin ends it.
  const [started, setStarted] = useState(false);

  // 1 or 2 routes once Directions is tapped; one of them is chosen.
  const {
    routeQuery,
    routeBounds,
    selectedRoute,
    selectRoute,
    routesRequested,
    requestRoutes,
    routeFrom,
    clearRoutes,
    reroute,
  } = useRoute({ destination, mode, locateUser, started });
  // During a trip the camera follows the user, until they move the map
  // themselves; the locate button turns it back on.
  const [following, setFollowing] = useState(false);
  // The friend the camera follows instead (their phone), or null. Picked
  // with Follow in the friends panel; anything else that moves the camera
  // (a drag, locate, Show all, a tapped friend, Start) stops it.
  const [followedFriend, setFollowedFriend] = useState(null);
  // Start runs the location checks first (allowed, precise, switched on);
  // if one fails, its message shows and the trip doesn't start.
  const startTrip = useCallback(async () => {
    if (!(await locateUser())) return;
    // Before anything changes on screen: the system dialog pauses the app,
    // and a sheet or camera animation running under it breaks the screen.
    await askToShowNotification();
    setStarted(true);
    setFollowing(true);
    setFollowedFriend(null);
    // Saved to History in the background; doesn't hold up the trip.
    addTrip(destination);
  }, [locateUser, addTrip, destination]);
  // Stop mid-way: routes are fetched again from where the user is now (the
  // cached ones are kept if they've moved less than 100 m). GPS is already
  // running during a trip, so the live position decides at once, in the same
  // render: same card, or the skeleton straight away (no old card first).
  const stopTrip = useCallback(() => {
    setStarted(false);
    if (userLngLat) routeFrom(userLngLat);
    else requestRoutes();
  }, [userLngLat, routeFrom, requestRoutes]);
  // In a room, after End trip: the sheet stays on "You've arrived" (Route
  // again instead of End trip), location keeps going to friends and the
  // camera keeps the user centered. Route again (or a cleared pin, or
  // leaving the room) ends it.
  const [ended, setEnded] = useState(false);
  if (ended && (!destination || !session)) setEnded(false);
  // End trip at the destination: the routes go, the pin stays. Not in a
  // room: straight back to the Directions sheet.
  const endTrip = useCallback(() => {
    setStarted(false);
    if (session) {
      setEnded(true);
      setArrived(session.code, true);
    }
    clearRoutes();
  }, [session, clearRoutes, setArrived]);
  // Back to the Directions sheet, to navigate again. The trip is no longer
  // arrived, so coming back to this room opens the normal sheet.
  const routeAgain = useCallback(() => {
    setEnded(false);
    if (session) setArrived(session.code, false);
  }, [session, setArrived]);
  // The map's angle from before the user's touch turned it, given back when
  // following comes back (see the follow effect). Without it, a walker (or a
  // vehicle with no direction yet) would keep the angle the fingers left.
  const restoreBearing = useRef(null);
  // A touch moved the map on purpose: stop following; `bearing` is the
  // angle from before it, for the locate button to give back.
  const pauseFollow = useCallback((bearing) => {
    restoreBearing.current = bearing ?? null;
    setFollowing(false);
    setFollowedFriend(null);
  }, []);
  // A touch that moved the map a little but didn't stop following: put the
  // camera back on the user now (the follow effect below runs again),
  // instead of waiting for a GPS fix that may not come while standing still.
  const [snapBackCount, bumpSnapBack] = useReducer((count) => count + 1, 0);
  const snapBack = useCallback((bearing) => {
    restoreBearing.current = bearing ?? null;
    bumpSnapBack();
  }, []);

  // GPS keeps going with the screen off or the app in the background (a
  // notification shows meanwhile): during a trip, and after End trip in a
  // room, where friends still get the location. Stops with them, or when
  // the trip screen closes.
  const keepLocating = started || ended;
  useEffect(() => {
    if (!keepLocating) return;
    startBackgroundLocation();
    return () => {
      stopBackgroundLocation();
    };
  }, [keepLocating]);

  // Distance and time left during the trip, live from GPS, the part of the
  // route still ahead, and the user's spot on it; going off the route asks
  // ORS for a new one.
  const route = routeQuery.data?.routes[selectedRoute];
  // A reroute tells the user, so the route line changing isn't a surprise.
  const { toast } = useAppToast();
  const rerouteWithToast = useCallback(
    (from, course) => {
      toast.show({
        variant: "default",
        label: "Rerouting…",
        description: "Finding a new route from where you are.",
      });
      reroute(from, course);
    },
    [toast, reroute],
  );
  const { remaining, ahead, onRouteLngLat } = useRouteProgress({
    route,
    userLngLat,
    userCourse,
    started,
    reroute: rerouteWithToast,
    destination,
    mode,
  });

  // Before Start: the user drove off the route on screen (e.g. kept driving
  // after Directions and missed its first turn, or is going the wrong way).
  // A toast says so, once per route, and the sheet's Start becomes Update
  // route. Back on the route, it's Start again. Nothing is fetched unless
  // they tap Update route.
  const leftRoute = useLeftRoute({
    route,
    userLngLat,
    userCourse,
    userSpeed,
    started,
    mode,
    destination,
  });
  // Update route reads the position through a ref, so the function stays
  // the same and the sheet doesn't re-render on every GPS fix. `toast` too:
  // HeroUI gives a new one each time a toast shows, which as an effect
  // dependency would show the toast below again and again.
  const latest = useRef(null);
  useEffect(() => {
    latest.current = {
      userLngLat,
      // The way they're driving, so the new route doesn't start with a
      // U-turn. Walkers: any way.
      course: mode !== "foot-walking" ? userCourse : null,
      toast,
    };
  }, [userLngLat, userCourse, mode, toast]);
  const updateRoute = useCallback(() => {
    const { userLngLat: from, course } = latest.current ?? {};
    if (from) reroute(from, course);
  }, [reroute]);
  // The route the toast was last shown for: once per route, even if the
  // user goes back on it and off again.
  const leftToastFor = useRef(null);
  const line = route?.geometry.coordinates;
  useEffect(() => {
    if (!leftRoute || leftToastFor.current === line) return;
    leftToastFor.current = line;
    latest.current.toast.show({
      variant: "warning",
      label: "You've left this route",
      description: "Tap Update route below to get a new one.",
    });
  }, [leftRoute, line]);

  // Reached the destination: the sheet says so; the trip runs on until the
  // user taps End trip.
  const arrived = useArrival({ destination, route, userLngLat, started, mode });

  // Long-press on the map drops a pin there; its routes wait for Directions.
  // During a trip the pin is locked; tap Stop first. In a room it's the
  // room's pin; leave the room first.
  const dropPin = useCallback(
    ([lng, lat]) => {
      if (started || pinLocked) return;
      clearRoutes();
      setDestination({
        name: "Dropped pin",
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lngLat: [lng, lat],
      });
    },
    [started, pinLocked, clearRoutes],
  );

  // A History card opens the map with its place in the params: pin it, the
  // same as a dropped pin (not during a trip or in a room; the pin is locked
  // then). The
  // params are then erased, so each tap is used once: Clear stays cleared,
  // and the same card tapped again pins again. Pinned while rendering.
  const { lng, lat, name } = useLocalSearchParams();
  const navigation = useNavigation(); // this (trip) screen's own
  const placeParams =
    lng != null && lat != null ? `${lng},${lat},${name}` : null;
  const [shownParams, setShownParams] = useState(null);
  if (placeParams !== shownParams) {
    setShownParams(placeParams);
    if (placeParams && !started && !pinLocked) {
      clearRoutes();
      setDestination({
        name: name ?? "Dropped pin",
        lngLat: [Number(lng), Number(lat)],
      });
    }
  }
  useEffect(() => {
    if (placeParams) {
      navigation.setParams({ lng: undefined, lat: undefined, name: undefined });
    }
  }, [placeParams, navigation]);

  // Joined a room: its pin becomes this phone's pin (the Room tab is only
  // reachable with no pin, so there's nothing to replace). The creator's own
  // pin is the same place, so nothing changes for them. Done while
  // rendering, once per room.
  const roomPin = room?.destination;
  const roomPinKey = roomPin ? `${room.code},${roomPin.lngLat}` : null;
  const [shownRoomPin, setShownRoomPin] = useState(null);
  if (roomPinKey !== shownRoomPin) {
    setShownRoomPin(roomPinKey);
    if (roomPin && !sameLngLat(roomPin.lngLat, destination?.lngLat)) {
      setDestination({ name: roomPin.name, lngLat: roomPin.lngLat });
    }
    // Back in a room marked arrived (End trip in it): straight to the
    // "You've arrived" sheet.
    const arrivedHere = rooms.some(
      (recent) => recent.code === room?.code && recent.arrived,
    );
    if (arrivedHere && !started) setEnded(true);
  }

  const clearDestination = useCallback(() => {
    clearRoutes();
    setStarted(false);
    setDestination(null);
  }, [clearRoutes]);

  // The Clear button undoes one step per tap: the routes first, then the pin
  // (not a room's pin; `canClear` is false then and the button hides).
  const canClear = routesRequested || !pinLocked;
  const clearStep = useCallback(() => {
    if (routesRequested) clearRoutes();
    else if (!pinLocked) clearDestination();
  }, [routesRequested, pinLocked, clearRoutes, clearDestination]);

  // Directions: routes from the user to the pin. The effect below fits them.
  const showDirections = requestRoutes;

  // New mode: the cache key changes, so its routes come from the cache or
  // ORS on their own. If the user has moved far, routes start from there.
  const changeMode = useCallback(
    (nextMode) => {
      setMode(nextMode);
      if (routesRequested) requestRoutes();
    },
    [routesRequested, requestRoutes],
  );

  // The sheet's real height, measured by the sheet itself.
  const [sheetHeight, setSheetHeight] = useState(0);

  // The friends side panel: opened from the room bar in the sheet, drawn
  // over the map and the sheet (see FriendsPanel).
  const [friendsOpen, setFriendsOpen] = useState(false);
  const openFriends = useCallback(() => setFriendsOpen(true), []);
  const closeFriends = useCallback(() => setFriendsOpen(false), []);

  // Fit [lng, lat] points on the map above the sheet: a friend's route
  // (tapped in the list), or everyone's (the friends button). All within
  // ~50 m (one spot, or a friend standing at the pin): centre on it instead
  // of zooming all the way in. During a trip this stops following the user,
  // like dragging the map; the locate button follows again.
  const fitOnMap = useCallback(
    (points) => {
      const spots = points.filter(Boolean);
      if (!spots.length) return;
      setFollowing(false);
      setFollowedFriend(null);
      const bounds = boundsOf(spots);
      const tiny =
        bounds[2] - bounds[0] < 0.0005 && bounds[3] - bounds[1] < 0.0005;
      if (tiny) showPin(spots[0], sheetHeight);
      else fitRoute(bounds, sheetHeight);
    },
    [fitRoute, showPin, sheetHeight],
  );

  // Show all routes above the sheet. Runs when new routes arrive (fetched or
  // from the cache) and again when the sheet grows to fit their cards, so
  // the fit uses its final height. Not during a trip (the camera follows the
  // user then); Stop runs it again.
  useEffect(() => {
    if (routeBounds && !started) fitRoute(routeBounds, sheetHeight);
  }, [routeBounds, sheetHeight, started, fitRoute]);

  // A new pin: move it above the sheet that opens for it. Runs again once the
  // sheet has measured its height. Only before Directions; after that the
  // routes are fitted instead (above).
  const pin = destination?.lngLat;
  useEffect(() => {
    if (pin && !routesRequested && !started && !ended) {
      showPin(pin, sheetHeight);
    }
  }, [pin, routesRequested, started, ended, sheetHeight, showPin]);

  // Follow the user on each GPS update. Vehicles turn the map with their
  // direction of travel; walkers keep the map as it is (their cone shows
  // which way the phone faces). After End trip: centered only, the map's
  // angle stays as it is.
  const turnWithTravel = started && mode !== "foot-walking";
  useEffect(() => {
    // The real GPS spot, where the arrow is (see UserMarker), on or off the
    // route, so the camera never lags behind it on the line.
    const here = userLngLat;
    if (!(started || ended) || !following || !here) return;
    // The direction of travel when there is one; otherwise, once, the angle
    // from before a touch turned the map (then it's left as it is again).
    const course =
      (turnWithTravel ? userCourse : null) ?? restoreBearing.current;
    restoreBearing.current = null;
    followUser(here, course, sheetHeight);
  }, [
    started,
    ended,
    following,
    userLngLat,
    userCourse,
    turnWithTravel,
    sheetHeight,
    followUser,
    snapBackCount,
  ]);

  // The locate button: during a trip it goes back to following, otherwise it
  // centres on the user once.
  const locate = useCallback(() => {
    setFollowedFriend(null);
    if (started || ended) setFollowing(true);
    else centerOnUser();
  }, [started, ended, centerOnUser]);

  // Follow in the friends panel: the camera follows that friend (zoomed out
  // a bit, north up) instead of this phone. Friends (map/Friends) moves it
  // on each of their updates with `showFollowedFriend`.
  const followFriend = useCallback((phone) => {
    setFollowing(false);
    setFollowedFriend(phone);
  }, []);
  const showFollowedFriend = useCallback(
    (lngLat) => followFriendStep(lngLat, sheetHeight),
    [followFriendStep, sheetHeight],
  );

  // The sheet writes its top edge here on every frame; with the screen height,
  // the map buttons work out how far to lift to stay above it.
  const screenHeight = useSharedValue(0);
  const sheetTop = useSharedValue(Number.MAX_SAFE_INTEGER); // closed

  const value = useMemo(
    () => ({
      // Map
      cameraRef,
      initialCenter,
      satellite,
      toggleSatellite,
      showStreetMap,
      centerOnUser: locate,
      pauseFollow,
      snapBack,
      fitOnMap,
      followedFriend, // the followed friend's phone, or null
      followFriend,
      showFollowedFriend,
      snapBackCount, // goes up when a small touch should put the camera back
      // Friends panel
      friendsOpen,
      openFriends,
      closeFriends,
      // Destination
      destination,
      dropPin,
      clearDestination,
      clearStep,
      canClear,
      // Routes
      mode,
      changeMode,
      routeQuery, // TanStack state: data, isLoading, error, refetch, ...
      selectedRoute,
      selectRoute,
      showDirections,
      leftRoute, // before Start: the user left the route on screen
      updateRoute, // a new route from where the user is now
      // Trip
      started,
      startTrip,
      stopTrip,
      endTrip,
      ended, // End trip tapped; true until Route again
      routeAgain,
      remaining, // { distance, duration } left, or null
      ahead, // [lng, lat] points of the route still ahead, or null
      onRouteLngLat, // the user's spot on the route line, or null when off it
      speed: userSpeed, // m/s from GPS, or null
      arrived,
      // Sheet ↔ map buttons
      setSheetHeight,
      screenHeight,
      sheetTop,
    }),
    [
      cameraRef,
      initialCenter,
      satellite,
      toggleSatellite,
      showStreetMap,
      locate,
      pauseFollow,
      snapBack,
      fitOnMap,
      followedFriend,
      followFriend,
      showFollowedFriend,
      snapBackCount,
      friendsOpen,
      openFriends,
      closeFriends,
      destination,
      dropPin,
      clearDestination,
      clearStep,
      canClear,
      mode,
      changeMode,
      routeQuery,
      selectedRoute,
      selectRoute,
      showDirections,
      leftRoute,
      updateRoute,
      started,
      startTrip,
      stopTrip,
      endTrip,
      ended,
      routeAgain,
      remaining,
      ahead,
      onRouteLngLat,
      userSpeed,
      arrived,
      screenHeight,
      sheetTop,
    ],
  );

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

// Portals (like the bottom sheet's) draw their content outside TripProvider,
// so the context doesn't reach it. Read `useTrip()` outside the portal and
// wrap the portal's content in this with that value to pass it through.
export function TripPortalBridge({ value, children }) {
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip() {
  const context = useContext(TripContext);
  if (!context) {
    throw new Error("useTrip must be used inside TripProvider");
  }
  return context;
}
