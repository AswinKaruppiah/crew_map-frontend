// How a friend's status is shown: a label and a coloured dot (a class name,
// written out in full so the styling tool finds it). The same everywhere —
// the room bar's avatars and the friends panel.
export const FRIEND_STATUS = {
  "not-started": { label: "Not started", dot: "bg-neutral-400" },
  driving: { label: "On the way", dot: "bg-blue-500" },
  stopped: { label: "Stopped", dot: "bg-amber-500" },
  arrived: { label: "Arrived", dot: "bg-green-600" },
};

// Offline (lost internet, closed the app) shows instead of their status:
// the status is kept for when they come back, but isn't live any more.
export const FRIEND_OFFLINE = { label: "Offline", dot: "bg-neutral-400" };

// { label, dot } for a friend from useFriendsList.
export function friendStatusOf(friend) {
  if (friend.offline) return FRIEND_OFFLINE;
  return FRIEND_STATUS[friend.status] ?? FRIEND_STATUS["not-started"];
}
