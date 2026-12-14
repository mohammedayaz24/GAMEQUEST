# CHIPS QUEST — The Vellore Adventure

A full-stack 3D real-world multiplayer adventure web application built for a 25-player college outing in Vellore, Tamil Nadu (`Vellore New Bus Stand` → `Periyar Park, Vellore`) on **15 December 2026** (`Asia/Kolkata`).

---

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, React Router DOM, Axios, Lucide React, Socket.IO Client, `canvas-confetti`
- **3D & Maps:** Three.js, React Three Fiber, Drei, MapLibre GL JS (OpenFreeMap 3D buildings + OpenStreetMap 2D fallback + 2D Eco Radar)
- **Backend:** Node.js, Express.js, MongoDB + Mongoose, Socket.IO, Helmet, CORS, `express-rate-limit`

---

## Verified Event Coordinates
- **Starting Location:** Vellore New Bus Stand (`12.9346° N, 79.1366° E`)
- **Destination Geofence:** Periyar Park, Vellore (`12.91765° N, 79.12886° E`, default radius `120m`)
- **Road Route:** Fetched via free OSRM routing (`router.project-osrm.org`) and cached server-side with a corridor fallback.

---

## Local Development Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your MONGO_URI and strong ADMIN_SECRET
npm install
npm run dev
```
Backend runs on `http://localhost:5000` (health check: `GET /api/health`).

### 2. Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

---

## Environment Variables

### `backend/.env`
- `PORT` — Server port (default `5000`)
- `NODE_ENV` — `development` or `production`
- `FRONTEND_URL` — Comma-separated allowed CORS origins (e.g. `https://chips-quest.vercel.app`)
- `MONGO_URI` — MongoDB Atlas connection string
- `ADMIN_SECRET` — Organizer secret key for `/admin` (never commit or expose in frontend)
- `EVENT_START_NAME`, `EVENT_START_LAT`, `EVENT_START_LNG` — `Vellore New Bus Stand`, `12.9346`, `79.1366`
- `EVENT_DEST_NAME`, `EVENT_DEST_LAT`, `EVENT_DEST_LNG` — `Periyar Park, Vellore`, `12.91765`, `79.12886`
- `GEOFENCE_RADIUS_METERS` — Arrival geofence radius in meters (default `120`)

### `frontend/.env`
- `VITE_API_URL` — Backend REST API base URL (e.g. `https://your-backend.onrender.com/api`)
- `VITE_SOCKET_URL` — Backend Socket.IO origin (e.g. `https://your-backend.onrender.com`)

---

## Production Deployment Guide (Free-Tier Friendly)

### 1. Database (MongoDB Atlas Free Tier)
1. Create an `M0` free cluster on MongoDB Atlas.
2. Add a database user and allow network access (`0.0.0.0/0` for dynamic cloud hosts, or your backend host IPs).
3. Copy the SRV URI into `MONGO_URI`.

### 2. Backend (Render / Railway / Fly.io)
1. Deploy the `backend/` folder with build command `npm install` and start command `npm start`.
2. Set all environment variables from `backend/.env.example`, using a strong random `ADMIN_SECRET` and your deployed frontend URL in `FRONTEND_URL`.
3. `app.set('trust proxy', 1)` is already enabled for HTTPS reverse proxies and Socket.IO WebSockets.

### 3. Frontend (Vercel / Netlify)
1. Deploy the `frontend/` folder with build command `npm run build` and output directory `dist`.
2. Set `VITE_API_URL` and `VITE_SOCKET_URL` to your deployed **HTTPS** backend URL.
3. Configure SPA fallback rewrite (`/* -> /index.html`) so direct visits to `/lobby`, `/map`, `/admin`, etc. resolve cleanly.

### Important Mobile GPS Requirement
- **HTTPS is mandatory in production:** Android Chrome and iOS Safari block `navigator.geolocation.watchPosition()` on plain HTTP origins (except `localhost`).
- **Keep screen open:** Mobile browsers pause GPS tracking when minimized or locked; remind participants to keep the website open during the race.

---

## 3D Character Assets & Animation System
- **Models Location:** `frontend/public/models/characters/<characterId>.glb` (12 distinct rigged glTF 2.0 binary models: `ninja`, `astronaut`, `warrior`, `explorer`, `robot`, `hacker`, `pirate`, `detective`, `alien`, `superhero`, `gamer`, `adventurer`).
- **Embedded Animation Clips:** Each `.glb` includes `Idle`, `Walk`, and `Run` skeletal node animations played via `THREE.AnimationMixer` with smooth `0.25s` cross-fades.
- **Asset Scripts:**
  - `node frontend/scripts/generateCharactersGlb.mjs` — regenerates all 12 `.glb` files.
  - `node frontend/scripts/verifyCharactersGlb.mjs` — parses all 12 `.glb` files with `GLTFLoader` and tests 25 simultaneous cloned instances.
- **Performance & Limitations:**
  - `MapAvatarLayer3D` renders all solo 3D walking avatars inside MapLibre's single shared WebGL context (preventing Android multi-canvas WebGL context loss) and reuses cached `.glb` buffers via `SkeletonUtils.clone`.
  - Characters are stylized low-poly procedural glTF rigs (`33–47 KB` each) optimized for mobile data and mid-range Android GPUs rather than heavy motion-captured meshes.
  - When WebGL is unavailable or `2D Radar` / `2D Flat` mode is selected, the map falls back to 2D character markers.
