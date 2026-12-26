import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useAuth } from '../auth/AuthContext';

const WebSocketContext = createContext(null);
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8080';

export function WebSocketProvider({ children }) {
  const { user } = useAuth();
  const wsRef = useRef(null);
  const listenersRef = useRef(new Set());
  const reconnectTimerRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [typingUsers, setTypingUsers] = useState({}); // { [senderId]: boolean }

  const subscribe = useCallback((listener) => {
    listenersRef.current.add(listener);
    return () => listenersRef.current.delete(listener);
  }, []);

  const sendRaw = useCallback((payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
      setOnlineUserIds(new Set());
      setTypingUsers({});
      return;
    }

    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setConnected(true);
        ws.send(JSON.stringify({ type: 'auth', userId: user.uid }));
      };

      ws.onmessage = (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.type === 'presence') {
          setOnlineUserIds(new Set(data.onlineUserIds || []));
        } else if (data.type === 'typing') {
          setTypingUsers((prev) => ({
            ...prev,
            [data.senderId]: Boolean(data.isTyping),
          }));
        }

        for (const fn of listenersRef.current) {
          fn(data);
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user?.uid]);

  const sendMessageWs = useCallback(
    (message) => sendRaw({ type: 'send_message', message }),
    [sendRaw]
  );

  const sendTypingWs = useCallback(
    (receiverId, isTyping) => {
      if (!user?.uid) return;
      sendRaw({ type: 'typing', senderId: user.uid, receiverId, isTyping });
    },
    [sendRaw, user?.uid]
  );

  const sendReadReceiptWs = useCallback(
    (conversationId, senderId, messageIds) => {
      if (!user?.uid || !messageIds?.length) return;
      sendRaw({
        type: 'message_read',
        conversationId,
        readerId: user.uid,
        senderId,
        messageIds,
      });
    },
    [sendRaw, user?.uid]
  );

  const sendEditWs = useCallback(
    (payload) => sendRaw({ type: 'message_edited', ...payload }),
    [sendRaw]
  );

  const sendDeleteWs = useCallback(
    (payload) => sendRaw({ type: 'message_deleted', ...payload }),
    [sendRaw]
  );

  const sendUserUpdatedWs = useCallback(
    (updatedUser) => sendRaw({ type: 'user_updated', user: updatedUser }),
    [sendRaw]
  );

  return (
    <WebSocketContext.Provider
      value={{
        connected,
        onlineUserIds,
        typingUsers,
        subscribe,
        sendMessageWs,
        sendTypingWs,
        sendReadReceiptWs,
        sendEditWs,
        sendDeleteWs,
        sendUserUpdatedWs,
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
