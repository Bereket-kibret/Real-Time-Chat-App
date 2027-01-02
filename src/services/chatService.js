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
  updateDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import {
  ref,
  set,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp as rtdbServerTimestamp,
} from 'firebase/database';
import { auth, db, rtdb, isFirebaseConfigured } from '../firebase/config';

const BATCH_LIMIT = 450;
const registeringUids = new Set();
const activeTypingTargets = new Set();

function requireFirebase() {
  if (!isFirebaseConfigured || !auth || !db || !rtdb) {
    throw new Error(
      'Firebase is not configured. Check your .env file and start the Firebase emulators.'
    );
  }
}

export function formatFirebaseError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase. Make sure the Firebase emulators are running.';
    default:
      return err?.message || 'An unexpected error occurred.';
  }
}

export function getConversationId(uid1, uid2) {
  return [uid1, uid2].sort().join('_');
}

function buildFallbackUser(fbUser) {
  return {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'User'),
    photoURL: fbUser.photoURL || '',
    bio: 'Hey there! I am using PulseChat.',
    createdAt: Date.now(),
    lastSeen: Date.now(),
  };
}

// --- Authentication ---
export async function registerUser({ email, password, displayName, photoURL = '' }) {
  requireFirebase();
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim();
  const cleanPhoto = photoURL.trim();

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  } catch (err) {
    throw new Error(formatFirebaseError(err));
  }

  registeringUids.add(cred.user.uid);
  try {
    await updateProfile(cred.user, {
      displayName: cleanName,
      ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
    });
    const now = Date.now();
    const userDoc = {
      uid: cred.user.uid,
      email: normalizedEmail,
      displayName: cleanName,
      photoURL: cleanPhoto,
      bio: 'Hey there! I am using PulseChat.',
      createdAt: now,
      lastSeen: now,
    };
    await setDoc(doc(db, 'users', cred.user.uid), userDoc);
    return userDoc;
  } catch (err) {
    throw new Error(formatFirebaseError(err));
  } finally {
    registeringUids.delete(cred.user.uid);
  }
}

export async function loginUser({ email, password }) {
  requireFirebase();
  const normalizedEmail = email.trim().toLowerCase();

  let cred;
  try {
    cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  } catch (err) {
    throw new Error(formatFirebaseError(err));
  }

  const now = Date.now();
  const userRef = doc(db, 'users', cred.user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    await updateDoc(userRef, { lastSeen: now });
    return { ...snap.data(), lastSeen: now };
  }

  const userData = {
    ...buildFallbackUser(cred.user),
    lastSeen: now,
  };
  await setDoc(userRef, userData);
  return userData;
}

async function withTimeout(promise, ms = 1500) {
  let timer;
  try {
    await Promise.race([
      promise,
      new Promise((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function logoutUser(uid) {
  requireFirebase();
  const currentUid = uid || auth.currentUser?.uid;

  if (currentUid && auth.currentUser?.uid === currentUid) {
    const cleanupTasks = [];

    // Clear active typing indicators while still authenticated
    for (const targetId of activeTypingTargets) {
      cleanupTasks.push(
        remove(ref(rtdb, `typing/${targetId}/${currentUid}`)).catch(() => {})
      );
    }
    activeTypingTargets.clear();

    // Mark offline in RTDB (WebSocket) and update Firestore lastSeen before signOut
    const statusRef = ref(rtdb, `status/${currentUid}`);
    cleanupTasks.push(
      onDisconnect(statusRef)
        .cancel()
        .catch(() => {})
        .then(() =>
          set(statusRef, {
            state: 'offline',
            lastSeen: rtdbServerTimestamp(),
          })
        )
        .catch(() => {})
    );

    cleanupTasks.push(
      updateDoc(doc(db, 'users', currentUid), { lastSeen: Date.now() }).catch(() => {})
    );

    await withTimeout(Promise.allSettled(cleanupTasks), 1500);
  }

  await signOut(auth);
}

export function subscribeAuth(callback) {
  if (!isFirebaseConfigured || !auth || !db) {
    callback(null);
    return () => {};
  }

  let unsubUserDoc = null;

  const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
    if (unsubUserDoc) {
      unsubUserDoc();
      unsubUserDoc = null;
    }

    if (!fbUser) {
      callback(null);
      return;
    }

    const userRef = doc(db, 'users', fbUser.uid);
    unsubUserDoc = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          callback(snap.data());
        } else if (!registeringUids.has(fbUser.uid)) {
          callback(buildFallbackUser(fbUser));
        }
      },
      (err) => {
        console.error('Auth profile subscription error:', err);
        if (!registeringUids.has(fbUser.uid)) {
          callback(buildFallbackUser(fbUser));
        }
      }
    );
  });

  return () => {
    if (unsubUserDoc) unsubUserDoc();
    unsubAuth();
  };
}

// --- User Management (Firestore real-time listener) ---
export function subscribeUsers(callback, onError) {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }

  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      callback(snap.docs.map((d) => d.data()));
    },
    (err) => {
      console.error('Users subscription error:', err);
      onError?.(err);
    }
  );
}

export async function updateUserProfile(uid, updates) {
  requireFirebase();
  const cleanUpdates = { lastSeen: Date.now() };
  for (const key of ['displayName', 'photoURL', 'bio']) {
    if (typeof updates[key] === 'string') {
      cleanUpdates[key] = updates[key].trim();
    }
  }

  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, cleanUpdates);

  if (auth.currentUser && auth.currentUser.uid === uid) {
    const authProfile = {};
    if (cleanUpdates.displayName !== undefined) {
      authProfile.displayName = cleanUpdates.displayName;
    }
    if (cleanUpdates.photoURL !== undefined) {
      authProfile.photoURL = cleanUpdates.photoURL;
    }
    if (Object.keys(authProfile).length > 0) {
      await updateProfile(auth.currentUser, authProfile);
    }
  }

  const snap = await getDoc(userRef);
  return snap.data();
}

// --- Real-Time Conversations & Messages (Firestore onSnapshot) ---
export function subscribeUserConversationsAndMessages(
  uid,
  onConversationMessages,
  onConversationRemoved,
  onError
) {
  if (!isFirebaseConfigured || !db || !uid) {
    return () => {};
  }

  const messageUnsubs = new Map();
  const convQuery = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', uid)
  );

  const unsubConvs = onSnapshot(
    convQuery,
    { includeMetadataChanges: true },
    (convSnap) => {
      const activeIds = new Set();

      for (const convDoc of convSnap.docs) {
        const convId = convDoc.id;
        activeIds.add(convId);

        // Wait until the parent conversation exists on the server before
        // subscribing to its messages subcollection; otherwise Firestore rules
        // checking exists(conversations/{convId}) can deny the sender's first
        // listener before the atomic writeBatch finishes committing.
        if (!messageUnsubs.has(convId) && !convDoc.metadata.hasPendingWrites) {
          const msgsQuery = query(
            collection(db, 'conversations', convId, 'messages'),
            orderBy('timestamp', 'asc')
          );
          const unsubMsgs = onSnapshot(
            msgsQuery,
            (msgSnap) => {
              const msgs = msgSnap.docs.map((d) => d.data());
              onConversationMessages(convId, msgs);
            },
            (err) => {
              console.error(`Messages subscription error (${convId}):`, err);
              messageUnsubs.delete(convId);
              onError?.(err);
            }
          );
          messageUnsubs.set(convId, unsubMsgs);
        }
      }

      for (const [convId, unsubMsgs] of messageUnsubs.entries()) {
        if (!activeIds.has(convId)) {
          unsubMsgs();
          messageUnsubs.delete(convId);
          onConversationRemoved?.(convId);
        }
      }
    },
    (err) => {
      console.error('Conversations subscription error:', err);
      onError?.(err);
    }
  );

  return () => {
    unsubConvs();
    for (const unsubMsgs of messageUnsubs.values()) {
      unsubMsgs();
    }
    messageUnsubs.clear();
  };
}

export async function saveMessage(message) {
  requireFirebase();
  const sortedParticipants = [message.senderId, message.receiverId].sort();
  const conversationId = getConversationId(message.senderId, message.receiverId);
  const payload = {
    id: message.id,
    conversationId,
    senderId: message.senderId,
    receiverId: message.receiverId,
    text: message.text,
    timestamp: message.timestamp,
    status: message.status === 'delivered' ? 'delivered' : 'sent',
    edited: false,
    deleted: false,
  };

  const batch = writeBatch(db);
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', payload.id);

  batch.set(
    convRef,
    {
      id: conversationId,
      participants: sortedParticipants,
      lastMessage: payload.text,
      lastMessageId: payload.id,
      lastMessageSenderId: payload.senderId,
      lastMessageDeleted: false,
      updatedAt: payload.timestamp,
    },
    { merge: true }
  );
  batch.set(msgRef, payload);

  await batch.commit();
  return payload;
}

export async function editMessage(conversationId, messageId, newText) {
  requireFirebase();
  const editedAt = Date.now();
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
    text: newText,
    edited: true,
    editedAt,
  });
  return { editedAt };
}

export async function deleteMessage(conversationId, messageId) {
  requireFirebase();
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
    deleted: true,
    text: 'This message was deleted',
  });
}

async function batchUpdateMessageStatus(conversationId, messageIds, status) {
  if (!messageIds?.length) return;
  requireFirebase();
  for (let i = 0; i < messageIds.length; i += BATCH_LIMIT) {
    const chunk = messageIds.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.update(doc(db, 'conversations', conversationId, 'messages', id), {
        status,
      });
    }
    await batch.commit();
  }
}

export async function markMessagesDelivered(conversationId, messageIds) {
  return batchUpdateMessageStatus(conversationId, messageIds, 'delivered');
}

export async function markMessagesRead(conversationId, messageIds) {
  return batchUpdateMessageStatus(conversationId, messageIds, 'read');
}

// --- Real-Time Presence & Typing (Firebase Realtime Database WebSocket) ---
export function subscribeConnectionAndPresence(uid, { onConnection, onPresence }) {
  if (!isFirebaseConfigured || !rtdb || !uid) {
    onConnection(false);
    onPresence(new Set(), {});
    return () => {};
  }

  let unmounted = false;
  const connectedRef = ref(rtdb, '.info/connected');
  const myStatusRef = ref(rtdb, `status/${uid}`);
  const allStatusRef = ref(rtdb, 'status');

  const unsubConnected = onValue(connectedRef, (snap) => {
    const isConnected = snap.val() === true;
    onConnection(isConnected);

    if (isConnected) {
      onDisconnect(myStatusRef)
        .set({
          state: 'offline',
          lastSeen: rtdbServerTimestamp(),
        })
        .then(() => {
          if (unmounted || auth.currentUser?.uid !== uid) return;
          return set(myStatusRef, {
            state: 'online',
            lastSeen: rtdbServerTimestamp(),
          });
        })
        .catch((err) => {
          console.error('RTDB presence error:', err);
        });
    }
  });

  const unsubStatus = onValue(
    allStatusRef,
    (snap) => {
      const onlineIds = new Set();
      const lastSeenMap = {};
      snap.forEach((child) => {
        const val = child.val();
        if (!val) return;
        if (val.state === 'online') {
          onlineIds.add(child.key);
        }
        if (typeof val.lastSeen === 'number') {
          lastSeenMap[child.key] = val.lastSeen;
        }
      });
      onPresence(onlineIds, lastSeenMap);
    },
    (err) => {
      console.error('RTDB status subscription error:', err);
    }
  );

  return () => {
    unmounted = true;
    unsubConnected();
    unsubStatus();
  };
}

export function subscribeTyping(uid, onTypingChange) {
  if (!isFirebaseConfigured || !rtdb || !uid) {
    onTypingChange({});
    return () => {};
  }

  const typingRef = ref(rtdb, `typing/${uid}`);
  return onValue(
    typingRef,
    (snap) => {
      const map = {};
      snap.forEach((child) => {
        if (child.val() === true) {
          map[child.key] = true;
        }
      });
      onTypingChange(map);
    },
    (err) => {
      console.error('RTDB typing subscription error:', err);
    }
  );
}

export function setTypingStatus(senderId, receiverId, isTyping) {
  if (!isFirebaseConfigured || !rtdb || !senderId || !receiverId || senderId === receiverId) {
    return;
  }

  const typingRef = ref(rtdb, `typing/${receiverId}/${senderId}`);

  if (isTyping) {
    activeTypingTargets.add(receiverId);
    onDisconnect(typingRef)
      .remove()
      .catch(() => {});
    set(typingRef, true).catch((err) => {
      console.error('RTDB typing set error:', err);
    });
  } else {
    activeTypingTargets.delete(receiverId);
    remove(typingRef).catch((err) => {
      console.error('RTDB typing clear error:', err);
    });
  }
}
