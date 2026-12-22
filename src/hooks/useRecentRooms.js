import Storage from "expo-sqlite/kv-store";
import { useCallback, useSyncExternalStore } from "react";

const RECENT_ROOMS_KEY = "recent-rooms";
// Only the latest rooms are kept; the oldest drops off.
const MAX_ROOMS = 10;

// One copy shared by every screen using the hook, like useHistory.
let current = JSON.parse(Storage.getItemSync(RECENT_ROOMS_KEY)) ?? [];
const listeners = new Set();
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getRooms = () => current;

// The saved rooms right now, outside React (for the active-rooms check).
export const getRecentRooms = getRooms;

function save(rooms) {
  current = rooms;
  listeners.forEach((listener) => listener());
  Storage.setItemSync(RECENT_ROOMS_KEY, JSON.stringify(current));
}

// Drops the rooms the server no longer has. Only codes that were `checked`
// can go: a room joined while the check was running stays.
export function removeGoneRooms(checked, active) {
  const gone = checked.filter((code) => !active.includes(code));
  if (gone.length === 0) return;
  save(current.filter((room) => !gone.includes(room.code)));
}

// The rooms this phone created or joined, newest first:
// { code, joinedAt, arrived? }. A shortcut for joining again with a tap
// instead of typing the code. addRoom(code) puts one at the top (the same
// code again moves up instead of showing twice, keeping `arrived`).
// setArrived(code, arrived): End trip in the room sets it, Route again
// clears it. Rooms that no longer exist are dropped by useActiveRooms.
export default function useRecentRooms() {
  const rooms = useSyncExternalStore(subscribe, getRooms);

  const addRoom = useCallback((code) => {
    const saved = current.find((recent) => recent.code === code);
    save(
      [
        { ...saved, code, joinedAt: Date.now() },
        ...current.filter((recent) => recent.code !== code),
      ].slice(0, MAX_ROOMS),
    );
  }, []);

  const setArrived = useCallback((code, arrived) => {
    save(
      current.map((recent) =>
        recent.code === code ? { ...recent, arrived } : recent,
      ),
    );
  }, []);

  return { rooms, addRoom, setArrived };
}
