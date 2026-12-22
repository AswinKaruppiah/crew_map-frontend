import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";

import useRecentRooms from "@/hooks/useRecentRooms";

// Our backend (crew_map-backend), from .env: the PC's Wi-Fi IP.
const API_URL = process.env.EXPO_PUBLIC_API_URL;

const RoomContext = createContext(null);

// Debug log for the room socket (shows in the Metro terminal): time, then
// the message.
const log = (...args) =>
  console.log(`[room] ${new Date().toISOString().slice(11, 23)}`, ...args);

// Kept outside the component on purpose: socket.volatile is a getter that
// marks the next emit as droppable. Inside the component the React Compiler
// reads it on every render, which made the next room:create get dropped.
const emitVolatile = (socket, event, data) => socket.volatile.emit(event, data);

// The room with one member's new status, and their final position if sent.
const withStatus = (room, phone, status, live) => ({
  ...room,
  members: room.members.map((m) => (m.phone === phone ? { ...m, status } : m)),
  live: live ? { ...room.live, [phone]: live } : room.live,
});

// The room this phone is in, kept live over a socket. Read it with useRoom().
//   room        { code, destination: { name, lngLat },
//                 members: [{ name, phone, host, isActive, status }],
//                 trips: { [phone]: { destination, mode, route } },
//                 live: { [phone]: { lngLat, heading, speed, remaining } } }
//               or null — `destination` is the creator's pin; `trips` and
//               `live` hold every member who has started (this phone
//               included), sent by each one's useShareTrip. `status` is
//               "not-started", "driving", "stopped" or "arrived";
//               `isActive` false means offline (lost internet or closed the
//               app). `host` only records who created the room: every
//               member is treated the same.
//   session     { code, name, phone } of the room we're in, or null (in
//               memory only; closing the app forgets it — rejoin from the
//               Room tab's recent rooms)
//   connected   in the room and connected right now (false while
//               reconnecting)
//   createRoom({ name, phone, destination }), joinRoom({ code, name, phone })
//               resolve to the room, or throw an Error for a toast
//   leaveRoom() leave the room for good: the server removes us with our
//               trip, position and status, and tells the others. Resolves
//               to true, or false if the server couldn't be told (we still
//               leave here; the others then see us offline)
//   shareTrip(trip), shareLocation(live), shareStatus(status, live?)
//               send this phone's trip / latest position / status
//   reportStatus(status)
//               this phone's trip status, in or out of a room (sent with
//               the next create / join / rejoin)
//   onMemberLeft(callback)
//               callback({ phone, name }) when another member leaves;
//               returns a function that stops it
export function RoomProvider({ children }) {
  // Not connected until we create or join a room.
  const [socket] = useState(() =>
    io(API_URL, { transports: ["websocket"], autoConnect: false }),
  );
  const [session, setSession] = useState(null);
  const [room, setRoom] = useState(null);
  const [connected, setConnected] = useState(false);
  const { addRoom } = useRecentRooms();

  // The socket callbacks below need the latest session.
  const sessionRef = useRef(session);
  const saveSession = useCallback((next) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  // This phone's trip status right now, kept up to date by useShareTrip
  // (in or out of a room). Sent inside create / join / rejoin, so the
  // server sets it before telling the others: otherwise they'd briefly see
  // the status saved before we went offline, then ours.
  const myStatus = useRef("not-started");
  const reportStatus = useCallback((status) => {
    myStatus.current = status;
  }, []);

  // Sends an event and waits for the reply. No reply in 10 s: the server
  // can't be reached.
  const send = useCallback(
    async (event, data) => {
      const started = Date.now();
      log(`send ${event}`, data, {
        connected: socket.connected,
        id: socket.id,
        inRoom: !!sessionRef.current,
      });
      socket.connect();
      const reply = await socket
        .timeout(10_000)
        .emitWithAck(event, data)
        .catch((error) => {
          log(`${event} TIMEOUT after ${Date.now() - started}ms`, {
            message: error?.message,
            connected: socket.connected,
            id: socket.id,
          });
          throw new Error("Can't reach the server. Check your connection.");
        });
      log(
        `${event} reply after ${Date.now() - started}ms`,
        reply.ok ? `ok ${reply.room?.code ?? ""}` : `error: ${reply.error}`,
      );
      if (!reply.ok) throw new Error(reply.error);
      return reply.room;
    },
    [socket],
  );

  const createRoom = useCallback(
    async ({ name, phone, destination }) => {
      const created = await send("room:create", {
        name,
        phone,
        destination,
        status: myStatus.current,
      });
      saveSession({ code: created.code, name, phone });
      setRoom(created);
      setConnected(true);
      addRoom(created.code);
      return created;
    },
    [send, saveSession, addRoom],
  );

  const joinRoom = useCallback(
    async ({ code, name, phone }) => {
      const joined = await send("room:join", {
        code,
        name,
        phone,
        status: myStatus.current,
      });
      saveSession({ code, name, phone });
      setRoom(joined);
      setConnected(true);
      addRoom(code);
      return joined;
    },
    [send, saveSession, addRoom],
  );

  // Tell the server we're leaving on purpose (so we're removed, not just
  // offline), then disconnect. Only while connected: connecting just to
  // leave would first rejoin the room. Either way we leave here.
  const leaveRoom = useCallback(async () => {
    log("leave room", sessionRef.current?.code);
    let told = false;
    if (socket.connected) {
      try {
        const reply = await socket
          .timeout(5_000)
          .emitWithAck("room:leave", {});
        told = reply.ok;
      } catch (error) {
        log("room:leave failed:", error?.message);
      }
    }
    saveSession(null);
    setRoom(null);
    setConnected(false);
    socket.disconnect();
    return told;
  }, [socket, saveSession]);

  // Others leaving: whoever wants to know (the trip screen's toast) listens.
  const leftListeners = useRef(new Set());
  const onMemberLeft = useCallback((callback) => {
    leftListeners.current.add(callback);
    return () => leftListeners.current.delete(callback);
  }, []);

  // Every member shares their own. The trip is sent on Start and reroute;
  // the position every ~2 s — volatile: if the connection is down, it's
  // dropped instead of queued (a newer one is coming anyway).
  const shareTrip = useCallback(
    (trip) => {
      log("share trip:", trip.destination.name, trip.route.length, "points", {
        connected: socket.connected,
      });
      socket.emit("trip:update", trip);
      // The server only sends it to the others; keep our own copy too.
      const phone = sessionRef.current?.phone;
      setRoom((r) => r && { ...r, trips: { ...r.trips, [phone]: trip } });
    },
    [socket],
  );

  const shareLocation = useCallback(
    (live) => {
      log("share location:", live.lngLat, { connected: socket.connected });
      emitVolatile(socket, "location:update", live);
      const phone = sessionRef.current?.phone;
      setRoom((r) => r && { ...r, live: { ...r.live, [phone]: live } });
    },
    [socket],
  );

  // When this phone's status changes; on Stop / Arrive with the final
  // position. Not volatile: a status must not be lost.
  const shareStatus = useCallback(
    (status, live) => {
      log("share status:", status, { connected: socket.connected });
      socket.emit("status:update", { status, live });
      const phone = sessionRef.current?.phone;
      setRoom((r) => r && withStatus(r, phone, status, live));
    },
    [socket],
  );

  useEffect(() => {
    let retry;

    // After a lost connection: back into the room we were in. The server may
    // still see us as online for a few seconds ("already in the room"), so
    // keep trying every 3 s until it lets us in.
    async function rejoin() {
      const current = sessionRef.current;
      if (!current) return;
      log("rejoin", current.code);
      try {
        setRoom(
          await send("room:join", { ...current, status: myStatus.current }),
        );
        setConnected(true);
      } catch (error) {
        log("rejoin failed, retry in 3 s:", error.message);
        retry = setTimeout(rejoin, 3_000);
      }
    }

    const onConnect = () => {
      log("connected", socket.id);
      rejoin();
    };
    const onDisconnect = (reason) => {
      log("disconnected:", reason);
      setConnected(false);
      clearTimeout(retry);
    };
    const onConnectError = (error) => log("connect_error:", error.message);
    const onMembers = (members) => {
      log(
        "members:",
        members.map((m) => `${m.name}${m.isActive ? "" : " (offline)"}`),
      );
      setRoom((r) => r && { ...r, members });
    };
    // Another member's trip / position, keyed by their phone.
    const onTrip = ({ phone, trip }) => {
      log("trip received from", phone, trip.route.length, "points");
      setRoom((r) => r && { ...r, trips: { ...r.trips, [phone]: trip } });
    };
    const onLocation = ({ phone, live }) => {
      log("location received from", phone, live.lngLat);
      setRoom((r) => r && { ...r, live: { ...r.live, [phone]: live } });
    };
    const onStatus = ({ phone, status, live }) => {
      log("status received from", phone, status);
      setRoom((r) => r && withStatus(r, phone, status, live));
    };
    // Someone left on purpose: drop their trip and position (the member
    // list comes separately), and tell the listeners. Left after arriving
    // (`stays`): kept at their last position, so nothing is dropped.
    const onLeft = ({ phone, name, stays }) => {
      log("member left:", name, phone);
      setRoom((r) => {
        if (!r || stays) return r;
        const { [phone]: _trip, ...trips } = r.trips;
        const { [phone]: _live, ...live } = r.live;
        return { ...r, trips, live };
      });
      leftListeners.current.forEach((callback) => callback({ phone, name }));
    };
    // The connection underneath the socket (reconnect attempts, errors).
    const onReconnectAttempt = (attempt) => log("reconnect attempt", attempt);
    const onManagerError = (error) => log("manager error:", error.message);

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("room:members", onMembers);
    socket.on("trip:updated", onTrip);
    socket.on("location:updated", onLocation);
    socket.on("status:updated", onStatus);
    socket.on("member:left", onLeft);
    socket.io.on("reconnect_attempt", onReconnectAttempt);
    socket.io.on("error", onManagerError);

    return () => {
      clearTimeout(retry);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("room:members", onMembers);
      socket.off("trip:updated", onTrip);
      socket.off("location:updated", onLocation);
      socket.off("status:updated", onStatus);
      socket.off("member:left", onLeft);
      socket.io.off("reconnect_attempt", onReconnectAttempt);
      socket.io.off("error", onManagerError);
      socket.disconnect();
    };
  }, [socket, send]);

  const value = useMemo(
    () => ({
      room,
      session,
      connected,
      createRoom,
      joinRoom,
      leaveRoom,
      shareTrip,
      shareLocation,
      shareStatus,
      reportStatus,
      onMemberLeft,
    }),
    [
      room,
      session,
      connected,
      createRoom,
      joinRoom,
      leaveRoom,
      shareTrip,
      shareLocation,
      shareStatus,
      reportStatus,
      onMemberLeft,
    ],
  );

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export const useRoom = () => useContext(RoomContext);
