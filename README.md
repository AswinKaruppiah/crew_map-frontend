# CrewMap 🗺️

A real-time group trip app built with React Native. Friends join a room with a 6-digit code, travel to the same meeting point, and see each other's live location, route and ETA on one shared map.

**Backend:** [crew_map-backend](https://github.com/AswinKaruppiah/crew_map-backend)

## 📥 Download

**[Download the Android APK](https://expo.dev/accounts/aswinth/projects/tracking/builds/65075fdd-b26f-42f6-8cc7-9637fc2967ee)** (version 1.0.0)

Open the link on your Android phone and tap **Install**, or scan the QR code on the page. Android may ask you to allow installs from your browser the first time.

## 📸 Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.jpg" width="220" alt="Home screen"/><br/>Home</td>
    <td align="center"><img src="docs/screenshots/trip-route.jpg" width="220" alt="Route to a dropped pin"/><br/>Route to a dropped pin</td>
    <td align="center"><img src="docs/screenshots/trip-friends.jpg" width="220" alt="Friends on the shared map"/><br/>Friends on the map</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/room-friends.jpg" width="220" alt="Room panel with friends' ETA"/><br/>Room and friends' ETA</td>
    <td align="center"><img src="docs/screenshots/join-room.jpg" width="220" alt="Join a room with a code"/><br/>Join a room</td>
    <td></td>
  </tr>
</table>

## ✨ Features

- 👥 **Rooms**: create a room with a destination pin; friends join with a 6-digit code
- 📍 **Live location**: every member's position, updated about once a second
- 🛣️ **Routes**: by car or bike, cycle or walk, with an alternative route to choose from
- 🔄 **Automatic rerouting**: when you miss a turn or head the wrong way
- ⏱️ **Live ETA**: adjusts to each person's real pace, not just the map's estimate
- 🏁 **Arrival detection**: knows when each member reaches the destination
- 📱 **Background tracking**: keeps sharing your location with the screen off
- 🛰️ **Map styles**: street and satellite views
- 🕘 **Recent rooms and trip history**: rejoin a room or look back at past trips

## 📖 How to Use

### 1. Set up your profile
Open **Profile** and add your **display name** and **phone number**. You need both to start a trip or join a room.

### 2. Start a trip
1. On the Home screen, tap **Start Trip** and allow location access.
2. **Press and hold** anywhere on the map to drop a pin at your destination.
3. Pick how you're travelling: **Car / Bike**, **Cycle** or **Walk**.
4. Tap **Directions**, then choose the main route or the alternative.
5. Tap **Start**.

### 3. Invite your friends
1. In the trip sheet, tap **Create room** to get a **6-digit code**.
2. Tap the code to copy it, or tap **Share room code** to send it.

### 4. Join a friend's room
1. On the Home screen, tap the **Join** button (the group icon).
2. Enter the 6-digit code and tap **Join**, or pick one of your **recent rooms**.
3. The destination is already set. Tap **Directions**, then **Start**.

### 5. During the trip
- See every friend's **position, route and ETA** on the map.
- Tap the **room bar** to see everyone's details, or **Show all friends on map**.
- Switch between the **street and satellite** map.
- Miss a turn and the app **reroutes you automatically**.
- You can lock your phone. Your location keeps updating while the **"Trip in progress"** notification is showing.

### 6. Finish
- When you reach the pin, you'll see **"You've arrived"**. Tap **End trip**.
- Tap **Stop** to end a trip early, or **Leave room** to leave the group.
- Your past trips are saved in **History**.

## 🛠️ Tech Stack

### Core
- React Native 0.86
- React 19
- Expo SDK 57
- Expo Router

### Maps & Location
- MapLibre React Native
- Expo Location and Expo Task Manager (background tracking)
- OpenRouteService (routing, through the backend)
- ArcGIS (satellite map tiles)

### Real-time & Data
- Socket.IO Client
- TanStack Query
- Expo SQLite (local trip history)

### UI & Styling
- Tailwind CSS v4
- Uniwind
- HeroUI Native
- React Native Reanimated
- Gorhom Bottom Sheet

## 🏗️ How It Works

- **Live location**: the app sends its position over Socket.IO about once a second. The server passes it to everyone in the room and keeps each member's last position, so it survives disconnects and server restarts.
- **Routing**: the app asks the backend for routes, and the backend calls OpenRouteService. The API key stays on the server and never ships in the app.
- **Noisy GPS**: a single GPS reading can jump tens of meters. The app waits for two readings in a row before deciding you left the route or arrived, uses a wider circle for leaving than for arriving, and reroutes at most once every 10 seconds.
- **Background tracking**: during a trip, an Android foreground service (the "Trip in progress" notification) keeps GPS running when the app is in the background or the phone is locked. It stops when the trip ends.

## 📂 Project Structure

```
src/
├── app/        Expo Router screens and layouts
├── pages/      Screen entry points
├── sections/   UI for each screen (trip map, sheets, home, history, profile)
├── components/ Shared UI components
├── context/    Location, room and trip state
├── hooks/      Logic: routes, rerouting, arrival, ETA, friends
├── services/   Backend calls, background location, map styles
└── utils/      Geo maths, formatting, clipboard
```

## 🚀 Getting Started

The app uses native modules (MapLibre and background location), so it runs as a development build, not in Expo Go.

1. Start the [backend](https://github.com/AswinKaruppiah/crew_map-backend).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file:
   ```bash
   # Backend address. On a real phone, use your computer's local IP, not localhost.
   EXPO_PUBLIC_API_URL=http://<your-computer-ip>:4000
   # ArcGIS key, for the satellite map style
   EXPO_PUBLIC_ARCGIS_API_KEY=your_arcgis_key
   ```
4. Build and run on Android:
   ```bash
   npx expo run:android
   ```

## 📄 License

Copyright © 2026 Aswinth K. All rights reserved.

This code is shared for viewing only. It may not be copied, modified, distributed or used without written permission from the author. See [LICENSE](LICENSE).
