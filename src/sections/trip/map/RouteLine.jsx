import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { memo, useMemo } from "react";

import Show from "@/components/Show";
import useAnimatedLngLat from "@/hooks/useAnimatedLngLat";
import useUserLocation from "@/hooks/useUserLocation";

const LINE_LAYOUT = { "line-cap": "round", "line-join": "round" };
const OUTLINE_PAINT = { "line-color": "#1D4ED8", "line-width": 9 };
const LINE_PAINT = { "line-color": "#3B82F6", "line-width": 6 };

// The line from the arrow to the start of the cut route, so the route always
// touches the arrow. The arrow sits on the real GPS spot, often a few meters
// beside the road, while the cut route starts at the user's spot on the
// line; this joins them. It starts where the arrow is shown (the same ~1 s
// glide as UserMarker), not the latest fix, so it stays on the arrow while
// it glides. Reads the live location itself, so only this re-renders on
// each GPS update. Separate from the main line so only these two points
// change every frame. Its outline goes under the main line's blue so the
// join doesn't show.
function RouteHead({ onRouteLngLat }) {
  const { userLngLat } = useUserLocation();
  const arrow = useAnimatedLngLat(userLngLat, 1000);
  const head = useMemo(
    () =>
      arrow && { type: "LineString", coordinates: [arrow, onRouteLngLat] },
    [arrow, onRouteLngLat],
  );

  if (!head) return null;

  return (
    <GeoJSONSource id="route-head" data={head}>
      <Layer
        id="route-head-outline"
        type="line"
        beforeId="route-line"
        layout={LINE_LAYOUT}
        paint={OUTLINE_PAINT}
      />
      <Layer
        id="route-head-line"
        type="line"
        layout={LINE_LAYOUT}
        paint={LINE_PAINT}
      />
    </GeoJSONSource>
  );
}

// The routes on the map: the chosen one in blue with a darker outline, the
// other (if ORS found one) in gray underneath, like Google Maps.
// `routes` are { geometry } from the routing service — 1 or 2 of them.
// During a trip (`started`) only the chosen one shows, and only `ahead` of
// the user ([lng, lat] points), so the part already travelled disappears.
// `onRouteLngLat` is the user's spot on the line (null while off it).
function RouteLine({ routes, selected, started, ahead, onRouteLngLat }) {
  // We ask ORS for at most 2 routes, so there's at most one other route.
  const other = started
    ? undefined
    : routes.find((_, index) => index !== selected);

  const fullLine = routes[selected].geometry;
  const line = useMemo(
    () =>
      started && ahead ? { type: "LineString", coordinates: ahead } : fullLine,
    [started, ahead, fullLine],
  );

  return (
    <>
      <GeoJSONSource id="route" data={line}>
        <Layer
          id="route-outline"
          type="line"
          layout={LINE_LAYOUT}
          paint={OUTLINE_PAINT}
        />
        <Layer
          id="route-line"
          type="line"
          layout={LINE_LAYOUT}
          paint={LINE_PAINT}
        />
      </GeoJSONSource>

      {/* After the blue source so "route-line" exists for its beforeId. */}
      <Show>
        <Show.If isTrue={started && !!ahead && !!onRouteLngLat}>
          <RouteHead onRouteLngLat={onRouteLngLat} />
        </Show.If>
      </Show>

      {/* After the blue source in code so "route-outline" already exists;
          beforeId then puts the gray line under it on the map. `?.`: Show.If
          builds its children even when false. */}
      <Show>
        <Show.If isTrue={!!other}>
          <GeoJSONSource id="route-other" data={other?.geometry}>
            <Layer
              id="route-other-line"
              type="line"
              beforeId="route-outline"
              layout={LINE_LAYOUT}
              paint={{ "line-color": "#9CA3AF", "line-width": 6 }}
            />
          </GeoJSONSource>
        </Show.If>
      </Show>
    </>
  );
}

export default memo(RouteLine);
