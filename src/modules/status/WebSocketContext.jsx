import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  subscribeConnectionAndPresence,
  subscribeTyping,
  setTypingStatus,
} from '../../services/chatService';

const WebSocketContext = createContext(null);

/**
 * Pure Firebase WebSocket provider backed by Firebase Realtime Database.
 * Uses `.info/connected`, `onDisconnect()` presence, and ephemeral typing nodes
 * over Firebase's persistent WebSocket transport.
 */
export function WebSocketProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [lastSeenByUser, setLastSeenByUser] = useState({});
  const [typingUsers, setTypingUsers] = useState({});

  useEffect(() => {
    if (!user?.uid) {
      setConnected(false);
      setOnlineUserIds(new Set());
      setLastSeenByUser({});
      setTypingUsers({});
      return;
    }

    const unsubPresence = subscribeConnectionAndPresence(user.uid, {
      onConnection: (isConnected) => setConnected(isConnected),
      onPresence: (onlineIds, lastSeenMap) => {
        setOnlineUserIds(onlineIds);
        setLastSeenByUser(lastSeenMap);
      },
    });

    const unsubTyping = subscribeTyping(user.uid, (typingMap) => {
      setTypingUsers(typingMap);
    });

    return () => {
      unsubPresence();
      unsubTyping();
    };
  }, [user?.uid]);

  const sendTypingWs = useCallback(
    (receiverId, isTyping) => {
      if (!user?.uid || !receiverId) return;
      setTypingStatus(user.uid, receiverId, isTyping);
    },
    [user?.uid]
  );

  return (
    <WebSocketContext.Provider
      value={{
        connected,
        onlineUserIds,
        lastSeenByUser,
        typingUsers,
        sendTypingWs,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocket() {
  const ctx = useContext(WebSocketContext);
  if (!ctx) throw new Error('useWebSocket must be used inside WebSocketProvider');
  return ctx;
}
