import React, { useEffect, useState } from 'react';
import { X, Save, User, Image, FileText } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { useAuth } from '../auth/AuthContext';

const PRESET_AVATARS = [
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Felix',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Aneka',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Leo',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Maya',
  'https://api.dicebear.com/9.x/avataaars/svg?seed=Zara',
];

export default function ProfileModal({ isOpen, onClose }) {
  const { user, updateProfile } = useAuth();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Sync form fields whenever modal opens or user data updates
  useEffect(() => {
    if (isOpen && user) {
      setDisplayName(user.displayName || '');
      setPhotoURL(user.photoURL || '');
      setBio(user.bio || '');
      setError('');
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateProfile({
        displayName: displayName.trim(),
        photoURL: photoURL.trim(),
        bio: bio.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3E2723]/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white border border-[#3E2723]/25 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#3E2723]/15 bg-[#FAF9F6]">
          <h3 className="text-lg font-semibold text-black">Your Profile</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#4E342E] hover:text-black hover:bg-[#C8E6C9]/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          <div className="flex flex-col items-center gap-3">
            <Avatar user={{ ...user, displayName, photoURL }} size="xl" />
            <p className="text-xs text-[#4E342E]">{user.email}</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-black mb-2">
              Quick Avatar Presets
            </label>
            <div className="flex items-center justify-center gap-2.5">
              {PRESET_AVATARS.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setPhotoURL(url)}
                  className={`rounded-full p-0.5 transition cursor-pointer ${
                    photoURL === url
                      ? 'ring-2 ring-[#3E2723] scale-105'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={url} alt="preset" className="w-9 h-9 rounded-full bg-[#FAF9F6]" />
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-100 border border-rose-300 px-3 py-2 text-xs text-black">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-black mb-1.5">Display Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#4E342E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl pl-10 pr-4 py-2 text-sm text-black focus:outline-none focus:border-[#3E2723]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-black mb-1.5">
              Profile Picture URL
            </label>
            <div className="relative">
              <Image className="w-4 h-4 text-[#4E342E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                placeholder="https://..."
                className="w-full bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl pl-10 pr-4 py-2 text-sm text-black focus:outline-none focus:border-[#3E2723]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-black mb-1.5">Bio</label>
            <div className="relative">
              <FileText className="w-4 h-4 text-[#4E342E] absolute left-3.5 top-3" />
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl pl-10 pr-4 py-2 text-sm text-black focus:outline-none focus:border-[#3E2723] resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-black hover:bg-[#FAF9F6] border border-[#3E2723]/20 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-[#3E2723] hover:bg-[#5D4037] disabled:opacity-50 text-white transition cursor-pointer"
            >
              <Save className="w-4 h-4 text-[#C8E6C9]" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
