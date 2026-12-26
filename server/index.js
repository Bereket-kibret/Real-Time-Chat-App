import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;
const DATA_FILE = path.join(__dirname, 'data.json');

// --- Local JSON persistence for Demo/Fallback Mode (when Firebase env is not set) ---
function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to read local store:', err);
  }
  return { users: [], messages: [] };
}

function saveStore(store) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save local store:', err);
  }
}

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function sanitizeUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 5 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

// --- HTTP Server (Health + Local Fallback API) ---
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true, onlineCount: clients.size });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
      const { email, password, displayName, photoURL } = await readJsonBody(req);
      if (!email || !password || !displayName) {
        return sendJson(res, 400, { error: 'Email, password, and display name are required.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      const store = loadStore();
      const normalizedEmail = email.trim().toLowerCase();
      if (store.users.some((u) => u.email === normalizedEmail)) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const newUser = {
        uid: crypto.randomUUID(),
        email: normalizedEmail,
        displayName: displayName.trim(),
        photoURL: photoURL?.trim() || '',
        bio: 'Hey there! I am using PulseChat.',
        passwordHash: hashPassword(password),
        createdAt: Date.now(),
        lastSeen: Date.now(),
      };
      store.users.push(newUser);
      saveStore(store);
      broadcastAll({ type: 'users_changed' });
      return sendJson(res, 201, { user: sanitizeUser(newUser) });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const { email, password } = await readJsonBody(req);
      const store = loadStore();
      const normalizedEmail = (email || '').trim().toLowerCase();
      const user = store.users.find((u) => u.email === normalizedEmail);
      if (!user || user.passwordHash !== hashPassword(password || '')) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      user.lastSeen = Date.now();
      saveStore(store);
      return sendJson(res, 200, { user: sanitizeUser(user) });
    }

    if (req.method === 'GET' && url.pathname === '/api/users') {
      const store = loadStore();
      return sendJson(res, 200, { users: store.users.map(sanitizeUser) });
    }

    if (req.method === 'PATCH' && url.pathname.startsWith('/api/users/')) {
      const uid = url.pathname.split('/').pop();
      const updates = await readJsonBody(req);
      const store = loadStore();
      const idx = store.users.findIndex((u) => u.uid === uid);
      if (idx === -1) return sendJson(res, 404, { error: 'User not found.' });
      const allowed = ['displayName', 'photoURL', 'bio'];
      for (const key of allowed) {
        if (typeof updates[key] === 'string') {
          store.users[idx][key] = updates[key].trim();
        }
      }
      saveStore(store);
      const safeUser = sanitizeUser(store.users[idx]);
      broadcastAll({ type: 'user_updated', user: safeUser });
      return sendJson(res, 200, { user: safeUser });
    }

    if (req.method === 'GET' && url.pathname === '/api/messages') {
      const conversationId = url.searchParams.get('conversationId');
      const store = loadStore();
      const msgs = conversationId
        ? store.messages.filter((m) => m.conversationId === conversationId)
        : store.messages;
      return sendJson(res, 200, { messages: msgs });
    }

    if (req.method === 'POST' && url.pathname === '/api/messages') {
      const msg = await readJsonBody(req);
      const store = loadStore();
      const isRecipientOnline = clients.has(msg.receiverId);
      const saved = {
        ...msg,
        status: isRecipientOnline ? 'delivered' : 'sent',
      };
      store.messages.push(saved);
      saveStore(store);
      return sendJson(res, 201, { message: saved });
    }

    if (req.method === 'PATCH' && url.pathname.startsWith('/api/messages/')) {
      const id = url.pathname.split('/').pop();
      const updates = await readJsonBody(req);
      const store = loadStore();
      const idx = store.messages.findIndex((m) => m.id === id);
      if (idx === -1) return sendJson(res, 404, { error: 'Message not found.' });
      store.messages[idx] = { ...store.messages[idx], ...updates };
      saveStore(store);
      return sendJson(res, 200, { message: store.messages[idx] });
    }

    if (req.method === 'POST' && url.pathname === '/api/messages/mark-read') {
      const { conversationId, messageIds } = await readJsonBody(req);
      const store = loadStore();
      const idSet = new Set(messageIds || []);
      for (const m of store.messages) {
        if (m.conversationId === conversationId && idSet.has(m.id)) {
          m.status = 'read';
        }
      }
      saveStore(store);
      return sendJson(res, 200, { ok: true });
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Server error' });
  }
});

// --- WebSocket Real-Time Server ---
const wss = new WebSocketServer({ server });

/** @type {Map<string, Set<import('ws').WebSocket>>} */
const clients = new Map();

function sendToUser(userId, payload) {
  const sockets = clients.get(userId);
  if (!sockets) return false;
  const raw = JSON.stringify(payload);
  let sent = false;
  for (const ws of sockets) {
    if (ws.readyState === 1) {
      ws.send(raw);
      sent = true;
    }
  }
  return sent;
}

function broadcastAll(payload) {
  const raw = JSON.stringify(payload);
  for (const sockets of clients.values()) {
    for (const ws of sockets) {
      if (ws.readyState === 1) {
        ws.send(raw);
      }
    }
  }
}

function broadcastPresence() {
  broadcastAll({
    type: 'presence',
    onlineUserIds: Array.from(clients.keys()),
  });
}

wss.on('connection', (ws) => {
  let currentUserId = null;

  ws.on('message', (data) => {
    let payload;
    try {
      payload = JSON.parse(data.toString());
    } catch {
      return;
    }

    switch (payload.type) {
      case 'auth': {
        const { userId } = payload;
        if (!userId) return;
        currentUserId = userId;
        if (!clients.has(userId)) {
          clients.set(userId, new Set());
        }
        clients.get(userId).add(ws);
        broadcastPresence();
        break;
      }

      case 'send_message': {
        const { message } = payload;
        if (!message) return;
        const recipientOnline = clients.has(message.receiverId);
        const deliveredMsg = {
          ...message,
          status: recipientOnline ? 'delivered' : 'sent',
        };
        sendToUser(message.receiverId, { type: 'new_message', message: deliveredMsg });
        sendToUser(message.senderId, { type: 'new_message', message: deliveredMsg });
        if (recipientOnline) {
          sendToUser(message.senderId, {
            type: 'message_status',
            conversationId: message.conversationId,
            messageId: message.id,
            status: 'delivered',
          });
        }
        break;
      }

      case 'typing': {
        const { senderId, receiverId, isTyping } = payload;
        if (!senderId || !receiverId) return;
        sendToUser(receiverId, { type: 'typing', senderId, isTyping: Boolean(isTyping) });
        break;
      }

      case 'message_read': {
        const { conversationId, senderId, messageIds } = payload;
        if (!senderId || !messageIds?.length) return;
        sendToUser(senderId, {
          type: 'message_status_batch',
          conversationId,
          messageIds,
          status: 'read',
        });
        break;
      }

      case 'message_edited': {
        const { conversationId, messageId, senderId, receiverId, text, editedAt } = payload;
        const event = { type: 'message_edited', conversationId, messageId, text, editedAt };
        sendToUser(receiverId, event);
        sendToUser(senderId, event);
        break;
      }

      case 'message_deleted': {
        const { conversationId, messageId, senderId, receiverId } = payload;
        const event = { type: 'message_deleted', conversationId, messageId };
        sendToUser(receiverId, event);
        sendToUser(senderId, event);
        break;
      }

      case 'user_updated': {
        broadcastAll({ type: 'user_updated', user: payload.user });
        break;
      }

      default:
        break;
    }
  });

  ws.on('close', () => {
    if (currentUserId && clients.has(currentUserId)) {
      const set = clients.get(currentUserId);
      set.delete(ws);
      if (set.size === 0) {
        clients.delete(currentUserId);
        // Update lastSeen in local store if user exists there
        const store = loadStore();
        const user = store.users.find((u) => u.uid === currentUserId);
        if (user) {
          user.lastSeen = Date.now();
          saveStore(store);
        }
      }
      broadcastPresence();
    }
  });
});

server.listen(PORT, () => {
  console.log(`[PulseChat WS] WebSocket & API server listening on http://localhost:${PORT}`);
});
