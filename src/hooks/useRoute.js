import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";

import { fetchRoutes, isNetworkError } from "@/services/routing";
import { distanceMeters } from "@/utils/geo";

// Moved less than this since the last routes: reuse them from the cache.
const REFETCH_AFTER_METERS = 100;

// Road routes from the user to `destination` for the travel `mode`, through
// TanStack Query. Each result is cached under its pin, mode and start point,
// so switching back to a mode already loaded shows it instantly, no ORS call
// (cache times are in services/queryClient.js).
//
// `routeQuery` is TanStack's own state, used as is by the screen:
//   data          { routes, bounds } — routes are
//                 { geometry, distance, duration, steps }
//   isLoading     first load for this pin + mode (nothing to show yet)
//   isRefetching  refreshing in the background (old routes still shown)
//   isFetching    either of the two above
//   isError/error the last try failed (after its retry)
//   refetch()     try again
export default function useRoute({ destination, mode, locateUser, started }) {
  // Where the routes start ({ lngLat, course }): saved when Directions is
  // tapped, so live GPS updates don't change the cache key every second.
  // `course` is set only by a reroute (the way the user is driving).
  // Null = not asked yet.
  const [routeStart, setRouteStart] = useState(null);

  const query = useQuery({
    queryKey: [
      "routes",
      destination?.lngLat,
      mode,
      routeStart?.lngLat,
      routeStart?.course,
    ],
    queryFn: () =>
      fetchRoutes(
        routeStart.lngLat,
        destination.lngLat,
        mode,
        routeStart.course,
      ),
    // Only once Directions has been tapped for this pin.
    enabled: destination !== null && routeStart !== null,
    // One more try only if the request never reached ORS.
    retry: (failureCount, error) => failureCount < 1 && isNetworkError(error),
    // During a trip (a reroute loading), keep the old route on screen.
    placeholderData: (previous) => (started ? previous : undefined),
  });

  // Only the fields the screen uses, in a stable object: the trip context
  // re-renders on every GPS update, and a new object each time would
  // re-render the whole screen with it.
  const { data, error, isLoading, isRefetching, isFetching, isError, refetch } =
    query;

  // True from the Directions tap until the location checks finish (~85 ms),
  // before TanStack has a request to run. Counted as loading, so the skeleton
  // and "Finding…" show on the tap itself, not after those checks.
  const [locating, setLocating] = useState(false);

  const routeQuery = useMemo(
    () => ({
      data,
      error,
      // Routes already on screen stay there (no skeleton, no "Finding…").
      isLoading: isLoading || (locating && !data),
      isRefetching,
      isFetching: isFetching || locating,
      isError,
      refetch,
    }),
    [
      data,
      error,
      isLoading,
      isRefetching,
      isFetching,
      isError,
      refetch,
      locating,
    ],
  );

  // Routes from `now` ([lng, lat]). If the user is still near the saved
  // start, keep it, so the cache key (and cached routes) stay the same.
  const routeFrom = useCallback((now) => {
    setRouteStart((start) =>
      start && distanceMeters(start.lngLat, now) < REFETCH_AFTER_METERS
        ? start
        : { lngLat: now, course: null },
    );
  }, []);

  // Ask for routes from where the user is now, after the location checks.
  const requestRoutes = useCallback(async () => {
    setLocating(true);
    try {
      const now = await locateUser();
      if (now) routeFrom(now);
    } finally {
      // Same render as setRouteStart: TanStack's own loading takes over.
      setLocating(false);
    }
  }, [locateUser, routeFrom]);

  // The last routes' bounds, kept while new ones load, so the camera can fit
  // at once (e.g. on Stop) instead of waiting for them. Reset with the pin.
  const [lastBounds, setLastBounds] = useState(null);
  if (data?.bounds && data.bounds !== lastBounds) setLastBounds(data.bounds);
  if (routeStart === null && lastBounds !== null) setLastBounds(null);

  // New or cleared pin: no routes until Directions is tapped again.
  const clearRoutes = useCallback(() => setRouteStart(null), []);

  // Off the route during a trip: new routes from `from` ([lng, lat]),
  // starting the way the user is going (`course`, degrees; null = any way).
  const reroute = useCallback(
    (from, course) => setRouteStart({ lngLat: from, course }),
    [],
  );

  // The chosen route, remembered with the result it belongs to: any other
  // result (new mode, new pin, a refresh) starts on its best route, index 0.
  const [selection, setSelection] = useState(null);
  const selectRoute = useCallback(
    (index) => setSelection({ data, index }),
    [data],
  );

  return {
    routeQuery,
    // For the camera: the shown routes' bounds, or the last ones while new
    // routes load.
    routeBounds: data?.bounds ?? lastBounds,
    // `selection &&` first: with no routes yet, `data` and `selection?.data`
    // are both undefined, which would match and read null.index.
    selectedRoute: selection && selection.data === data ? selection.index : 0,
    selectRoute,
    routesRequested: routeStart !== null,
    requestRoutes,
    routeFrom,
    clearRoutes,
    reroute,
  };
}
