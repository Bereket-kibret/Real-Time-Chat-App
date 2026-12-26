# PulseChat — Real-Time Private Chat Application

A real-time one-to-one private messaging application built with **React.js**, **Tailwind CSS**, **React Router**, **WebSocket (`ws`)**, **Firebase Authentication**, and **Firebase Firestore**.

---

## Features

### 1. User Authentication (`src/modules/auth/`)
- User registration with display name, email, password, and optional profile picture URL
- Secure email/password login and logout
- Protected and public-only routes via React Router

### 2. User Management (`src/modules/users/`)
- Display all registered users sorted by recent activity and online status
- Live search users by name or email
- View and edit user profile (display name, profile picture URL / preset avatars, bio)

### 3. Private Chat — One-to-One (`src/modules/chat/`)
- Instant real-time message sending and receiving over WebSocket
- Distinct sender and receiver message bubbles
- Message timestamps and date dividers (`Today`, `Yesterday`, formatted dates)
- Persistent chat history

### 4. Real-Time Chat Status (`src/modules/status/`)
- Live online and offline presence indicators
- Real-time typing indicator (`is typing...`)
- Message delivery & read receipts:
  - **Sent** (single check)
  - **Delivered** (double check)
  - **Read** (highlighted double check)

### 5. Message Management (`src/modules/messages/`)
- Edit sent messages with `(edited)` indicator
- Delete sent messages
- Search messages within a conversation with highlighted matches and match count
- Full conversation history loading

---

## Technologies Used

| Technology | Purpose |
| --- | --- |
| **React.js** | Frontend user interface |
| **Tailwind CSS** | Application styling and responsive layout |
| **React Router** | Client-side page navigation (`/login`, `/register`, `/chat`) |
| **WebSocket (`ws`)** | Real-time messaging, presence, typing indicators, and read receipts |
| **Firebase Authentication** | User registration and login |
| **Firebase Firestore** | Storing users, conversations, and messages |

---

## Project Structure

```text
├── server/
│   └── index.js                # Node.js WebSocket & local fallback HTTP API server
├── src/
│   ├── components/
│   │   └── Avatar.jsx          # User avatar & online indicator component
│   ├── firebase/
│   │   └── config.js           # Firebase App, Auth, and Firestore initialization
│   ├── modules/
│   │   ├── auth/               # AuthContext, LoginPage, RegisterPage
│   │   ├── chat/               # ChatLayout, ChatWindow, MessageInput
│   │   ├── messages/           # MessageItem, MessageSearchBar
│   │   ├── status/             # WebSocketContext, StatusIndicator
│   │   └── users/              # UserList, ProfileModal
│   ├── services/
│   │   └── chatService.js      # Unified Firebase / Local WebSocket data service
│   ├── App.jsx                 # Router configuration
│   └── main.jsx                # React entry point
├── .env.example                # Environment variable template
├── index.html
├── package.json
└── vite.config.js
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for Firebase)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Fill in your Firebase project credentials from **Firebase Console → Project Settings → General**:
```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_WS_URL=ws://localhost:8080
```
> **Note:** If `VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_PROJECT_ID` are left empty, the app automatically runs in **Local WebSocket Mode** using the built-in Node.js API and `server/data.json` so you can test all features immediately across multiple browser tabs.

### 3. Run the Application
Start both the WebSocket server (`ws://localhost:8080`) and the Vite React frontend (`http://localhost:5173`):
```bash
npm run dev
```

### Available Scripts
- `npm run dev` — Run both the WebSocket server and Vite dev server concurrently
- `npm run dev:server` — Run only the WebSocket server (`node server/index.js`)
- `npm run dev:client` — Run only the Vite frontend (`vite`)
- `npm run build` — Build the production bundle into `dist/`
- `npm run preview` — Preview the production build
