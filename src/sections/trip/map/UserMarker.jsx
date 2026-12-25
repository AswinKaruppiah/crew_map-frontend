import { Marker } from "@maplibre/maplibre-react-native";
import { memo, useEffect } from "react";
import { View } from "react-native";
import { useDerivedValue, useSharedValue } from "react-native-reanimated";

import UserDot from "@/components/UserDot";
import { MARKER_Z } from "@/constants/map";
import useAnimatedLngLat from "@/hooks/useAnimatedLngLat";
import useHeading from "@/hooks/useHeading";
import useUserLocation from "@/hooks/useUserLocation";

import HeadingCone, { BEAM_SIZE } from "./HeadingCone";
import NavigationArrow from "./NavigationArrow";

// Reads the live location itself, so only this marker re-renders on each GPS
// update — not the map around it. `bearing` is the map's rotation.
//
// Normally a dot with a compass cone (which way the phone faces). With
// `showArrow` (a started Car/Bike or Cycle trip), an arrow pointing the way
// the user travels (GPS direction), since in a vehicle the phone often
// doesn't face forward and the compass is thrown off by the metal around it.
//
// `onRouteLngLat`: during a trip, the user's spot on the route line (null
// while off it). The marker sits there, so GPS a few meters off the road
// doesn't leave it beside the line; otherwise on the real GPS spot.
function UserMarker({ bearing, showArrow, onRouteLngLat }) {
  const { userLngLat, userCourse } = useUserLocation();
  // ~1 s glide matches the GPS update rate, so the dot moves continuously.
  const lngLat = useAnimatedLngLat(onRouteLngLat ?? userLngLat, 1000);
  const heading = useHeading();

  // GPS direction as a shared value (-1 = not known yet) for the arrow.
  const course = useSharedValue(-1);
  useEffect(() => course.set(userCourse ?? -1), [course, userCourse]);
  // The arrow follows GPS direction once the user has moved fast enough for
  // one; before that (just started, standing still) it follows the compass.
  const arrowHeading = useDerivedValue(() =>
    course.get() >= 0 ? course.get() : heading.get(),
  );

  if (!lngLat) return null;

  return (
    <Marker
      id="user-location"
      lngLat={lngLat}
      anchor="center"
      // Always above friends' avatars.
      style={{ zIndex: MARKER_Z.user }}
    >
      {/* Square box so the beam rotates around the dot's centre.
          collapsable={false}: without it React Native flattens this layout-only
          View away, and the Marker positions the beam and dot separately. */}
      <View
        collapsable={false}
        className="items-center justify-center"
        style={{ width: BEAM_SIZE, height: BEAM_SIZE }}
      >
        {/* Both stay mounted; only the opacity swaps. A newly mounted arrow
            or cone starts hidden until its first heading reading and then
            fades in, so mounting on Start/Stop showed late. */}
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center"
          style={{ opacity: showArrow ? 1 : 0 }}
        >
          <NavigationArrow course={arrowHeading} bearing={bearing} />
        </View>
        <View
          pointerEvents="none"
          className="absolute inset-0 items-center justify-center"
          style={{ opacity: showArrow ? 0 : 1 }}
        >
          <HeadingCone heading={heading} bearing={bearing} />
          <UserDot />
        </View>
      </View>
    </Marker>
  );
}

export default memo(UserMarker);
