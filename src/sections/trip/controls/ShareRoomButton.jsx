import { Share2 } from "lucide-react-native";
import { Pressable, Share } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useRoom } from "@/context/room/RoomContext";

// The message friends get. The code sits alone on its own line, so a
// long-press in WhatsApp / SMS selects just the code to copy.
const shareMessage = (code) =>
  `Join my CrewMap room 📍

Room code:
${code}

Open CrewMap → Room → enter the code.`;

// Closing the share sheet without sending is fine; nothing to report.
async function shareRoom(code) {
  try {
    await Share.share({
      title: "Join my CrewMap room",
      message: shareMessage(code),
    });
  } catch {
    // The share sheet couldn't open; Copy next to the code still works.
  }
}

// Share room, icon only, in the top-right corner of the trip map (across
// from the logo). Opens the phone's share sheet (WhatsApp, SMS, …) with the
// room code. Only while in a room.
export default function ShareRoomButton() {
  const insets = useSafeAreaInsets();
  const code = useRoom().session?.code;
  if (!code) return null;

  return (
    <Pressable
      onPress={() => shareRoom(code)}
      accessibilityRole="button"
      accessibilityLabel="Share room code"
      className="absolute right-5 h-12 w-12 items-center justify-center rounded-full border border-black/5 bg-white active:opacity-80"
      style={{
        top: insets.top + 12,
        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.18)",
      }}
    >
      <Share2 size={20} color="rgba(0,0,0,0.75)" strokeWidth={1.75} />
    </Pressable>
  );
}
