import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Lock, Mail, ArrowRight, AlertCircle } from 'lucide-react';
import { useAuth } from './AuthContext';
import { isFirebaseConfigured } from '../../firebase/config';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate('/chat');
    } catch (err) {
      setError(err.message || 'Failed to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#1E40AF] via-[#60A5FA] to-[#FFFFFF] px-4 py-12 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-white/30 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-[#0284C7]/30 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white border border-[#3E2723]/20 rounded-2xl p-8 shadow-xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-xl bg-[#3E2723] flex items-center justify-center shadow-md">
            <MessageSquare className="w-6 h-6 text-[#C8E6C9]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-black tracking-tight">PulseChat</h1>
            <p className="text-xs text-[#4E342E]">Real-Time Private Messaging</p>
          </div>
        </div>

        <h2 className="text-2xl font-semibold text-black mb-1">Welcome back</h2>
        <p className="text-sm text-[#4E342E] mb-6">
          Sign in to continue your private conversations.
        </p>

        {!isFirebaseConfigured && (
          <div className="mb-5 rounded-xl bg-[#DCFCE7] border border-[#81C784] px-3.5 py-2.5 text-xs text-black">
            Running in <span className="font-semibold">Local WebSocket Mode</span> (Firebase env not set). Register two accounts in separate tabs to test live chat!
          </div>
        )}

        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-rose-100 border border-rose-300 px-3.5 py-2.5 text-sm text-black">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#3E2723]" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-black mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#4E342E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl pl-10 pr-4 py-2.5 text-sm text-black placeholder-[#4E342E]/50 focus:outline-none focus:border-[#3E2723] focus:ring-1 focus:ring-[#3E2723] transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-black mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#4E342E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl pl-10 pr-4 py-2.5 text-sm text-black placeholder-[#4E342E]/50 focus:outline-none focus:border-[#3E2723] focus:ring-1 focus:ring-[#3E2723] transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 bg-[#3E2723] hover:bg-[#5D4037] disabled:opacity-50 text-white font-medium py-2.5 rounded-xl shadow-md transition cursor-pointer"
          >
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4 text-[#C8E6C9]" />
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#4E342E]">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="text-[#3E2723] hover:underline font-semibold">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
