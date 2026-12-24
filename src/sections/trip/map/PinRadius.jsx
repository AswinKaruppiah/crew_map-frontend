import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { memo, useMemo } from "react";

import { circlePolygon } from "@/utils/geo";

// A light green shade (not just more see-through), so it stays visible.
const FILL_PAINT = { "fill-color": "#86EFAC", "fill-opacity": 0.3 };
const BORDER_PAINT = { "line-color": "#16A34A", "line-width": 2 };

// The arrival circle around the pin: inside it (for a couple of GPS fixes)
// counts as arrived. `meters` is arrivalMeters(mode) from useArrival.
function PinRadius({ lngLat, meters }) {
  const circle = useMemo(() => circlePolygon(lngLat, meters), [lngLat, meters]);

  return (
    <GeoJSONSource id="pin-radius" data={circle}>
      <Layer id="pin-radius-fill" type="fill" paint={FILL_PAINT} />
      <Layer id="pin-radius-border" type="line" paint={BORDER_PAINT} />
    </GeoJSONSource>
  );
}

export default memo(PinRadius);
