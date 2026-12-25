import { Camera, Map } from "@maplibre/maplibre-react-native";
import { useCallback, useRef } from "react";
import { View } from "react-native";
import { useSharedValue } from "react-native-reanimated";

import Show from "@/components/Show";
import { MAP_STYLE } from "@/constants/map";
import { useTrip } from "@/context/trip/TripContext";
import { arrivalMeters } from "@/hooks/useArrival";
import useSatelliteStyle from "@/hooks/useSatelliteStyle";
import { bearingDifference, screenDistance } from "@/utils/geo";

import DestinationMarker from "./DestinationMarker";
import Friends from "./Friends";
import PinRadius from "./PinRadius";
import RouteLine from "./RouteLine";
import SatelliteStatus from "./SatelliteStatus";
import UserMarker from "./UserMarker";

// How far a touch must move the map to stop following the user: a drag
// (screen points), a pinch (zoom levels) or a turn (degrees).
const FOLLOW_BREAK_POINTS = 40;
const FOLLOW_BREAK_ZOOM = 0.5;
const FOLLOW_BREAK_DEGREES = 15;

// The map with the user, the pin, the routes and friends in the room. GPS
// updates re-render only UserMarker, and friends' updates only Friends —
// never the map itself.
export default function TripMap() {
  const {
    cameraRef,
    initialCenter,
    destination,
    routeQuery,
    selectedRoute,
    satellite,
    dropPin,
    showStreetMap,
    started,
    mode,
    pauseFollow,
    snapBack,
    ahead,
    onRouteLngLat,
  } = useTrip();

  // After Start, vehicles get the GPS-direction arrow; walkers keep the
  // compass cone (the phone is usually held facing forward).
  const showArrow = started && mode !== "foot-walking";

  // Map rotation, so the heading cone still points the real-world direction.
  // A shared value: rotating the map doesn't re-render anything.
  const bearing = useSharedValue(0);

  // ArcGIS satellite style. Until it's ready (or if it fails),
  // SatelliteStatus covers the map.
  const {
    style: satelliteStyle,
    error: satelliteError,
    retry: retrySatellite,
  } = useSatelliteStyle(satellite);
  const showSatellite = satellite && !!satelliteStyle;

  // The map where the user's touch began; null when no touch is being
  // measured (none yet, or it already stopped following).
  const touchStart = useRef(null);

  // The user dragging, pinching or turning the map stops the trip camera
  // following them, so they can look around. Only past a small threshold,
  // so a finger brushing the map doesn't; below it, the next GPS fix moves
  // the camera back. Camera moves made by the app don't count.
  const handleRegionWillChange = useCallback((event) => {
    const { userInteraction, center, zoom, bearing } = event.nativeEvent;
    if (userInteraction) touchStart.current = { center, zoom, bearing };
  }, []);

  const handleRegionChange = useCallback(
    (event) => {
      const view = event.nativeEvent;
      bearing.set(view.bearing);
      const start = touchStart.current;
      if (!start || !view.userInteraction) return;
      const movedOnPurpose =
        screenDistance(start.center, view.center, view.zoom) >
          FOLLOW_BREAK_POINTS ||
        Math.abs(view.zoom - start.zoom) > FOLLOW_BREAK_ZOOM ||
        bearingDifference(view.bearing, start.bearing) > FOLLOW_BREAK_DEGREES;
      if (movedOnPurpose) {
        touchStart.current = null;
        pauseFollow(start.bearing);
      }
    },
    [bearing, pauseFollow],
  );

  // The touch is over; the next one is measured afresh. Still measured means
  // it stayed under the threshold (an accidental move): back onto the user.
  const handleRegionDidChange = useCallback(
    (event) => {
      bearing.set(event.nativeEvent.bearing);
      const start = touchStart.current;
      if (!start) return;
      touchStart.current = null;
      snapBack(start.bearing);
    },
    [bearing, snapBack],
  );

  // Holding a finger on the map picks that spot as the destination.
  const handleLongPress = useCallback(
    (event) => dropPin(event.nativeEvent.lngLat),
    [dropPin],
  );

  return (
    <View className="flex-1 bg-brand-gray">
      <Map
        // Street map underneath while satellite loads; it's covered anyway.
        mapStyle={showSatellite ? satelliteStyle : MAP_STYLE}
        // Android's default surface view is black until its first frame;
        // a texture view stays see-through, so the gray behind shows instead.
        androidView="texture"
        logo={false}
        compass={false}
        attribution={false}
        onLongPress={handleLongPress}
        onRegionWillChange={handleRegionWillChange}
        onRegionIsChanging={handleRegionChange}
        onRegionDidChange={handleRegionDidChange}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{ center: initialCenter, zoom: 17 }}
          // Satellite photos stop around here; past it the map goes grey
          // (e.g. fitting a route only a few meters long).
          maxZoom={19}
        />

        {/* Friends in the room. First, so their routes sit under this
            phone's route (layers added first are drawn lowest). */}
        <Friends />

        {/* The arrival circle, under this phone's route and the markers. */}
        <Show>
          <Show.If isTrue={!!destination}>
            <PinRadius
              lngLat={destination?.lngLat}
              meters={arrivalMeters(mode)}
            />
          </Show.If>
        </Show>

        {/* `?.`: Show.If builds its children even when false. */}
        <Show>
          <Show.If isTrue={!!routeQuery.data}>
            <RouteLine
              routes={routeQuery.data?.routes}
              selected={selectedRoute}
              started={started}
              ahead={ahead}
              onRouteLngLat={onRouteLngLat}
            />
          </Show.If>
        </Show>
        <Show>
          <Show.If isTrue={!!destination}>
            <DestinationMarker lngLat={destination?.lngLat} />
          </Show.If>
        </Show>
        <UserMarker
          bearing={bearing}
          showArrow={showArrow}
          onRouteLngLat={onRouteLngLat}
        />
      </Map>

      <Show>
        <Show.If isTrue={satellite && !satelliteStyle}>
          <SatelliteStatus
            error={satelliteError}
            onRetry={retrySatellite}
            onShowStreetMap={showStreetMap}
          />
        </Show.If>
      </Show>
    </View>
  );
}
