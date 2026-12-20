// Room checks over plain HTTP (crew_map-backend). Joining and everything
// live in a room go over Socket.IO instead (context/room/RoomContext.jsx).
const ACTIVE_ROOMS_URL = `${process.env.EXPO_PUBLIC_API_URL}/api/rooms/active`;

// True if the request never reached the backend (no internet, server down
// or still waking up). Worth one more try.
export const isNetworkError = (error) => error?.isNetworkError === true;

// Which of these room codes still exist on the server. A room is gone after
// 24 h with no activity.
// Resolves to the codes that exist (a subset of `codes`), or throws.
export async function fetchActiveRooms(codes) {
  let response;
  try {
    response = await fetch(ACTIVE_ROOMS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codes }),
    });
  } catch (error) {
    throw Object.assign(error, { isNetworkError: true });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error ?? "Couldn't check your rooms");
  }
  return data.codes;
}
