import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase/config';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080';
const LOCAL_SESSION_KEY = 'pulsechat_session_user';

export function getConversationId(uid1, uid2) {
  return [uid1, uid2].sort().join('_');
}

// --- Authentication ---
export async function registerUser({ email, password, displayName, photoURL = '' }) {
  if (isFirebaseConfigured) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, {
      displayName: displayName.trim(),
      photoURL: photoURL.trim() || null,
    });
    const userDoc = {
      uid: cred.user.uid,
      email: email.trim().toLowerCase(),
      displayName: displayName.trim(),
      photoURL: photoURL.trim(),
      bio: 'Hey there! I am using PulseChat.',
      createdAt: Date.now(),
      lastSeen: Date.now(),
    };
    await setDoc(doc(db, 'users', cred.user.uid), userDoc);
    return userDoc;
  }

  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, displayName, photoURL }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Registration failed');
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(data.user));
  return data.user;
}

export async function loginUser({ email, password }) {
  if (isFirebaseConfigured) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const userRef = doc(db, 'users', cred.user.uid);
    const snap = await getDoc(userRef);
    const userData = snap.exists()
      ? snap.data()
      : {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: cred.user.displayName || email.split('@')[0],
          photoURL: cred.user.photoURL || '',
          bio: 'Hey there! I am using PulseChat.',
          createdAt: Date.now(),
        };
    await setDoc(userRef, { ...userData, lastSeen: Date.now() }, { merge: true });
    return { ...userData, lastSeen: Date.now() };
  }

  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Login failed');
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(data.user));
  return data.user;
}

export async function logoutUser() {
  if (isFirebaseConfigured) {
    await signOut(auth);
    return;
  }
  localStorage.removeItem(LOCAL_SESSION_KEY);
}

export function subscribeAuth(callback) {
  if (isFirebaseConfigured) {
    return onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        callback(null);
        return;
      }
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      if (snap.exists()) {
        callback(snap.data());
      } else {
        callback({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || 'User',
          photoURL: fbUser.photoURL || '',
          bio: '',
        });
      }
    });
  }

  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    callback(raw ? JSON.parse(raw) : null);
  } catch {
    callback(null);
  }
  return () => {};
}

// --- User Management ---
export async function fetchUsers() {
  if (isFirebaseConfigured) {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => d.data());
  }
  const res = await fetch(`${API_BASE}/api/users`);
  const data = await res.json();
  return data.users || [];
}

export function subscribeUsers(callback) {
  if (isFirebaseConfigured) {
    return onSnapshot(collection(db, 'users'), (snap) => {
      callback(snap.docs.map((d) => d.data()));
    });
  }
  fetchUsers().then(callback).catch(console.error);
  return () => {};
}

export async function updateUserProfile(uid, updates) {
  if (isFirebaseConfigured) {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, updates);
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, {
        displayName: updates.displayName,
        photoURL: updates.photoURL || null,
      });
    }
    const snap = await getDoc(userRef);
    return snap.data();
  }

  const res = await fetch(`${API_BASE}/api/users/${uid}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to update profile');
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(data.user));
  return data.user;
}

// --- Messages & Conversations ---
export async function fetchMessages(conversationId) {
  if (isFirebaseConfigured) {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('timestamp', 'asc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  }
  const res = await fetch(
    `${API_BASE}/api/messages?conversationId=${encodeURIComponent(conversationId)}`
  );
  const data = await res.json();
  return data.messages || [];
}

export async function fetchAllMessagesForUser(uid) {
  if (isFirebaseConfigured) {
    // Load conversations where user participates
    const convSnap = await getDocs(collection(db, 'conversations'));
    const allMsgs = [];
    for (const cDoc of convSnap.docs) {
      const cData = cDoc.data();
      if (cData.participants?.includes(uid)) {
        const msgsSnap = await getDocs(
          query(collection(db, 'conversations', cDoc.id, 'messages'), orderBy('timestamp', 'asc'))
        );
        msgsSnap.forEach((m) => allMsgs.push(m.data()));
      }
    }
    return allMsgs;
  }
  const res = await fetch(`${API_BASE}/api/messages`);
  const data = await res.json();
  return (data.messages || []).filter((m) => m.senderId === uid || m.receiverId === uid);
}

export async function saveMessage(message) {
  if (isFirebaseConfigured) {
    const convRef = doc(db, 'conversations', message.conversationId);
    await setDoc(
      convRef,
      {
        id: message.conversationId,
        participants: [message.senderId, message.receiverId],
        lastMessage: message.text,
        updatedAt: message.timestamp,
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'conversations', message.conversationId, 'messages', message.id),
      message
    );
    return message;
  }

  const res = await fetch(`${API_BASE}/api/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });
  const data = await res.json();
  return data.message || message;
}

export async function editMessage(conversationId, messageId, newText) {
  const editedAt = Date.now();
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: newText,
      edited: true,
      editedAt,
    });
    return { editedAt };
  }

  await fetch(`${API_BASE}/api/messages/${messageId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: newText, edited: true, editedAt }),
  });
  return { editedAt };
}

export async function deleteMessage(conversationId, messageId) {
  if (isFirebaseConfigured) {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deleted: true,
      text: 'This message was deleted',
    });
    return;
  }

  await fetch(`${API_BASE}/api/messages/${messageId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deleted: true, text: 'This message was deleted' }),
  });
}

export async function markMessagesRead(conversationId, messageIds) {
  if (!messageIds.length) return;
  if (isFirebaseConfigured) {
    const batch = writeBatch(db);
    for (const id of messageIds) {
      batch.update(doc(db, 'conversations', conversationId, 'messages', id), {
        status: 'read',
      });
    }
    await batch.commit();
    return;
  }

  await fetch(`${API_BASE}/api/messages/mark-read`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId, messageIds }),
  });
}
