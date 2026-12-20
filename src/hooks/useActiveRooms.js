import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

import useRecentRooms, {
  getRecentRooms,
  removeGoneRooms,
} from "@/hooks/useRecentRooms";
import { fetchActiveRooms, isNetworkError } from "@/services/rooms";

// Asks the server which saved rooms still exist and drops the rest from
// the phone, so the list only offers rooms that can be joined.
async function syncRecentRooms() {
  const checked = getRecentRooms().map((room) => room.code);
  const active = await fetchActiveRooms(checked);
  removeGoneRooms(checked, active);
  // Something to cache; the list itself comes from the phone's storage.
  return active;
}

// The recent rooms, checked against the server each time the screen is
// shown. Returns:
//   rooms      the saved rooms left after the check, newest first
//   isEmpty    nothing saved (or every room expired): nothing to check
//   isLoading  first check running, nothing verified to show yet
//   isError    the check failed and nothing was verified yet
//   isFetching any check running (first one, refresh or Try again)
//   error, refetch
// A failed refresh keeps the list from the last good check.
export default function useActiveRooms() {
  const { rooms } = useRecentRooms();
  const hasRooms = rooms.length > 0;

  const query = useQuery({
    // No codes in the key: the check reads the saved rooms when it runs.
    // A room just joined is active anyway, so no need to check it again.
    queryKey: ["active-rooms"],
    queryFn: syncRecentRooms,
    enabled: hasRooms,
    // Always check again when the screen is shown (rooms expire on the
    // server while the app sits in the background).
    staleTime: 0,
    // Render's server may be waking up: one more try if it wasn't reached.
    retry: (failureCount, error) => failureCount < 1 && isNetworkError(error),
  });

  const { data, error, isLoading, isError, isFetching, refetch } = query;

  // Tab screens stay mounted, so check again each time the screen comes
  // back. The first focus is skipped: useQuery already checks on mount.
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      // cancelRefetch: false joins a check already running instead of
      // starting another.
      if (focusedBefore.current && hasRooms) refetch({ cancelRefetch: false });
      focusedBefore.current = true;
    }, [hasRooms, refetch]),
  );

  return {
    rooms,
    isEmpty: !hasRooms,
    isLoading: hasRooms && isLoading,
    isError: hasRooms && isError && data === undefined,
    isFetching,
    error,
    refetch,
  };
}
