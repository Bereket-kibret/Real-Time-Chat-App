# PulseChat — Real-Time Private Chat Application

A real-time one-to-one private messaging application built with **React.js**, **Tailwind CSS**, **React Router**, and **Firebase** (**Firebase Authentication**, **Cloud Firestore**, and **Firebase Realtime Database WebSocket**).

---

## Architecture

Everything runs purely on **Firebase** (no custom Node/WebSocket backend server):

- **Firebase Authentication (`9099`)**: User registration, sign-in, sign-out, and per-profile persistent sessions (separate Chrome profiles hold separate accounts cleanly).
- **Cloud Firestore (`8080`)**: Stores `users`, `conversations`, and `messages`. Real-time `onSnapshot` listeners push new users, new conversations, messages, edits, deletes, and delivery/read receipts live without page refreshes.
- **Firebase Realtime Database (`9000`)**: Uses Firebase's native persistent WebSocket (`ws://127.0.0.1:9000/.ws?...`) with `.info/connected` and `onDisconnect()` for live connection status, online/offline presence, `lastSeen` timestamps, and typing indicators.
- **Firebase Emulator UI (`4000`)**: Local web console to inspect Auth users, Firestore collections, and Realtime Database nodes.

---

## Features

- **User Authentication (`src/modules/auth/`)**: Register, login, logout, and protected/public routes.
- **User Management (`src/modules/users/`)**: Live registered user list, live search, and profile editing (display name, avatar URL / presets, bio).
- **One-to-One Private Chat (`src/modules/chat/`)**: Instant message delivery without refresh, date dividers, persistent chat history.
- **Real-Time Status (`src/modules/status/`)**: Firebase WebSocket connection indicator, live online/offline presence & `lastSeen`, live typing indicator, and sent/delivered/read receipts.
- **Message Management (`src/modules/messages/`)**: Edit messages `(edited)`, soft-delete messages, and search within conversations.

---

## Getting Started (Local Firebase Emulator Suite)

### 1. Prerequisites
- **Node.js** (v18+)
- **Java** (required by the Firebase Firestore and Realtime Database emulators)
- **Firebase CLI** (`npm install -g firebase-tools`)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Variables
`.env` is preconfigured for the local Firebase Emulator Suite (matching `.env.example`). To connect to a live Firebase project instead, replace the values with your Firebase Console project config and set `VITE_USE_FIREBASE_EMULATORS=false`.

### 4. Start Firebase Emulators + App
Run both the local Firebase Emulator Suite (`auth`, `firestore`, `database`, `ui`) and the Vite dev server together:
```bash
npm run dev
```

- **App:** http://localhost:5173
- **Firebase Emulator UI:** http://127.0.0.1:4000

To test real-time chat between two users, open http://localhost:5173 in **two separate Chrome profiles** and register a new account in each. No pre-made accounts are seeded.

### Available Scripts
- `npm run dev` — Start local Firebase emulators and Vite dev server concurrently
- `npm run emulators` — Start only the Firebase emulators (`auth`, `firestore`, `database`)
- `npm run dev:client` — Start only the Vite frontend
- `npm run build` — Build production bundle into `dist/`
- `npm run preview` — Preview production build
