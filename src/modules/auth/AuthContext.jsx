import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  loginUser,
  logoutUser,
  registerUser,
  subscribeAuth,
  updateUserProfile,
} from '../../services/chatService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeAuth((u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const register = async (payload) => {
    const newUser = await registerUser(payload);
    setUser(newUser);
    return newUser;
  };

  const login = async (payload) => {
    const loggedIn = await loginUser(payload);
    setUser(loggedIn);
    return loggedIn;
  };

  const logout = async () => {
    await logoutUser(user?.uid);
    setUser(null);
  };

  const updateProfile = async (updates) => {
    if (!user) return null;
    const updated = await updateUserProfile(user.uid, updates);
    setUser(updated);
    return updated;
  };

  return (
    <AuthContext.Provider value={{ user, loading, register, login, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
