import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Camera,
  Check,
  Handshake,
  Lock,
  LogOut,
  Palette,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { ThemeToggle } from './ThemeToggle';
import { PWAInstallButton } from './PWAInstallButton';
import { compressImageFile } from '../utils/mediaUtils';
import { ROLE_LABELS, validateProfilePayload } from '../utils/platformLogic';
import type { MemberProfile, ThemeMode, UserRole } from '../types/platform';

export interface NotificationPrefs {
  connections: boolean;
  messages: boolean;
  replies: boolean;
  newPosts: boolean;
}

interface SettingsViewProps {
  profile: MemberProfile;
  userEmail: string;
  isEmailVerified: boolean;
  isAdmin: boolean;
  theme: ThemeMode;
  interests: string[];
  notifPrefs: NotificationPrefs;
  onToggleTheme: () => void;
  onSaveProfile: (
    patch: Partial<MemberProfile> & {
      avatarBlobDataUrl?: string | null;
      coverBlobDataUrl?: string | null;
    },
  ) => Promise<void>;
  onUpdateNotifPrefs: (next: NotificationPrefs) => void;
  onUpdateInterests: (next: string[]) => void;
  onResetFeedSignals: () => void;
  onResetPassword: (email: string) => Promise<void>;
  onSignOut: () => void;
  onOpenAdmin: () => void;
  onOpenPartner: () => void;
}

type SettingsCategory = 'profile' | 'appearance' | 'notifications' | 'privacy' | 'security';

const CATEGORIES: { id: SettingsCategory; label: string; description: string; icon: typeof UserIcon }[] = [
  { id: 'profile', label: 'Profile Edit', description: 'Name, bio, photos, and role', icon: UserIcon },
  { id: 'appearance', label: 'Appearance', description: 'Theme & display style', icon: Palette },
  { id: 'notifications', label: 'Notifications', description: 'Alerts & reply updates', icon: Bell },
  { id: 'privacy', label: 'Feed & Privacy', description: 'Interests & recommendations', icon: SlidersHorizontal },
  { id: 'security', label: 'Security & Account', description: 'Password, access & log out', icon: Lock },
];

const SUGGESTED_TOPICS = [
  'Joint Ventures',
  'SaaS & DevTools',
  'Fintech',
  'AI & Agents',
  'Climate & Hardware',
  'Bootstrapping',
  'Fundraising',
  'Beginner Guides',
];

export function SettingsView({
  profile,
  userEmail,
  isEmailVerified,
  isAdmin,
  theme,
  interests,
  notifPrefs,
  onToggleTheme,
  onSaveProfile,
  onUpdateNotifPrefs,
  onUpdateInterests,
  onResetFeedSignals,
  onResetPassword,
  onSignOut,
  onOpenAdmin,
  onOpenPartner,
}: SettingsViewProps) {
  const [category, setCategory] = useState<SettingsCategory>('profile');

  // Profile form state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [role, setRole] = useState<UserRole>(profile.role);
  const [headline, setHeadline] = useState(profile.headline);
  const [bio, setBio] = useState(profile.bio);
  const [focus, setFocus] = useState(profile.focus);
  const [seeking, setSeeking] = useState(profile.seeking);
  const [offering, setOffering] = useState(profile.offering);
  const [location, setLocation] = useState(profile.location);
  const [avatarDraft, setAvatarDraft] = useState<string | null | undefined>(undefined);
  const [coverDraft, setCoverDraft] = useState<string | null | undefined>(undefined);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  // Feed interests draft
  const [newInterest, setNewInterest] = useState('');
  const [feedResetDone, setFeedResetDone] = useState(false);

  // Security actions
  const [resetSending, setResetSending] = useState(false);
  const [securityMessage, setSecurityMessage] = useState<{ text: string; isError?: boolean } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setRole(profile.role);
    setHeadline(profile.headline);
    setBio(profile.bio);
    setFocus(profile.focus);
    setSeeking(profile.seeking);
    setOffering(profile.offering);
    setLocation(profile.location);
  }, [profile]);

  const effectiveAvatar =
    avatarDraft === null ? '' : avatarDraft !== undefined ? avatarDraft : profile.avatarUrl;
  const effectiveCover =
    coverDraft === null ? '' : coverDraft !== undefined ? coverDraft : profile.coverUrl || '';

  const handleImageSelect = async (file: File | undefined, target: 'avatar' | 'cover') => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileMessage({ text: 'Choose a JPG, PNG, or WebP image.', isError: true });
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      if (target === 'avatar') setAvatarDraft(compressed.dataUrl);
      else setCoverDraft(compressed.dataUrl);
      setProfileMessage(null);
    } catch (err) {
      setProfileMessage({
        text: err instanceof Error ? err.message : 'Unable to process image.',
        isError: true,
      });
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfilePayload({ displayName, handle, headline, bio });
    if (!check.ok) {
      setProfileMessage({ text: check.error || 'Please check your profile fields.', isError: true });
      return;
    }
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        handle: handle.trim(),
        role,
        headline: headline.trim(),
        bio: bio.trim(),
        focus: focus.trim(),
        seeking: seeking.trim(),
        offering: offering.trim(),
        location: location.trim(),
        ...(avatarDraft !== undefined ? { avatarBlobDataUrl: avatarDraft } : {}),
        ...(coverDraft !== undefined ? { coverBlobDataUrl: coverDraft } : {}),
      });
      setAvatarDraft(undefined);
      setCoverDraft(undefined);
      setProfileMessage({ text: 'Profile changes saved.' });
    } catch (err) {
      setProfileMessage({
        text: err instanceof Error ? err.message : 'Unable to save profile.',
        isError: true,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleInterest = (topic: string) => {
    if (interests.includes(topic)) {
      onUpdateInterests(interests.filter((t) => t !== topic));
    } else {
      onUpdateInterests([...interests, topic].slice(0, 10));
    }
  };

  const handleAddCustomInterest = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newInterest.trim().slice(0, 28);
    if (!cleaned || interests.includes(cleaned)) return;
    onUpdateInterests([...interests, cleaned].slice(0, 10));
    setNewInterest('');
  };

  const handleSendPasswordReset = async () => {
    if (!userEmail) {
      setSecurityMessage({ text: 'No email address is linked to this session.', isError: true });
      return;
    }
    setResetSending(true);
    setSecurityMessage(null);
    try {
      await onResetPassword(userEmail);
      setSecurityMessage({ text: `Password reset link sent to ${userEmail}.` });
    } catch (err) {
      setSecurityMessage({
        text: err instanceof Error ? err.message : 'Unable to send password reset email.',
        isError: true,
      });
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B0B0B] tracking-tight">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
            Manage your profile, appearance, notifications, feed preferences, and account security.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#B3001B] hover:text-white transition-all cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Log Out</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Category Navigation */}
        <aside className="lg:col-span-4 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-2 sm:p-3">
          <div className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
            {CATEGORIES.map((item) => {
              const Icon = item.icon;
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 sm:py-3 rounded-2xl text-left transition-all whitespace-nowrap lg:whitespace-normal shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                      : 'text-zinc-600 hover:bg-[#F5F5F7] hover:text-[#0B0B0B]'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      active ? 'bg-[#B3001B] text-white' : 'bg-[#F5F5F7] text-[#0B0B0B]'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-sm font-semibold">{item.label}</span>
                    <span
                      className={`hidden lg:block text-[11px] truncate ${
                        active ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Category Panel */}
        <section className="lg:col-span-8 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-7">
          {category === 'profile' && (
            <form onSubmit={handleSubmitProfile} className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Profile Edit</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Update how founders, investors, and builders see you across Core Joint.
                </p>
              </div>

              {/* Cover + Avatar uploaders */}
              <div className="space-y-3">
                <div className={`relative h-28 sm:h-36 rounded-2xl overflow-hidden ${effectiveCover ? 'bg-[#0B0B0B]' : 'bg-[#E5E5EA] dark:bg-[#1E1E24]'}`}>
                  {effectiveCover ? (
                    <img src={effectiveCover} alt="Cover preview" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full" />
                  )}
                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageSelect(e.target.files?.[0], 'cover')}
                      className="hidden"
                      id="settings-cover-upload"
                    />
                    <label
                      htmlFor="settings-cover-upload"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 text-[#0B0B0B] text-[11px] font-semibold shadow-rupal-xs cursor-pointer hover:bg-[#B3001B] hover:text-white transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cover</span>
                    </label>
                    {effectiveCover && (
                      <button
                        type="button"
                        onClick={() => setCoverDraft(null)}
                        aria-label="Remove cover image"
                        className="p-1.5 rounded-xl bg-[#0B0B0B]/80 text-white hover:bg-[#B3001B] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={displayName || profile.displayName} src={effectiveAvatar} role={role} size="lg" />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleImageSelect(e.target.files?.[0], 'avatar')}
                      className="hidden"
                      id="settings-avatar-upload"
                    />
                    <label
                      htmlFor="settings-avatar-upload"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Upload Photo</span>
                    </label>
                    {effectiveAvatar && (
                      <button
                        type="button"
                        onClick={() => setAvatarDraft(null)}
                        className="px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-medium text-zinc-600 hover:text-[#B3001B] cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Display Name</span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Handle</span>
                  <input
                    type="text"
                    value={handle}
                    onChange={(e) => setHandle(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Primary Role</span>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  >
                    <option value="founder">{ROLE_LABELS.founder}</option>
                    <option value="investor">{ROLE_LABELS.investor}</option>
                    <option value="beginner">{ROLE_LABELS.beginner}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Location</span>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="London, Lagos, Remote..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#0B0B0B]">Headline</span>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Founder building payments infrastructure"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#0B0B0B]">Bio</span>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs resize-none"
                />
              </label>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Focus</span>
                  <input
                    type="text"
                    value={focus}
                    onChange={(e) => setFocus(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Seeking</span>
                  <input
                    type="text"
                    value={seeking}
                    onChange={(e) => setSeeking(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#0B0B0B]">Offering</span>
                  <input
                    type="text"
                    value={offering}
                    onChange={(e) => setOffering(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] outline-none focus:bg-white focus:shadow-rupal-xs"
                  />
                </label>
              </div>

              {profileMessage && (
                <p
                  role={profileMessage.isError ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${profileMessage.isError ? 'text-[#B3001B]' : 'text-[#0B0B0B]'}`}
                >
                  {profileMessage.text}
                </p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </form>
          )}

          {category === 'appearance' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Appearance</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Switch between light and dark themes across Core Joint.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F5F7]">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0B0B0B]">Theme Mode</p>
                  <p className="text-xs text-zinc-500">
                    Currently using {theme === 'dark' ? 'Dark' : 'Light'} mode.
                  </p>
                </div>
                <div className="shrink-0">
                  <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="pill" />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (theme === 'dark') onToggleTheme();
                  }}
                  className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                    theme === 'light'
                      ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                      : 'bg-[#F5F5F7] text-[#0B0B0B] hover:opacity-90'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="w-4 h-4 rounded-full bg-white shadow-rupal-xs" />
                    <span className="w-4 h-4 rounded-full bg-[#F5F5F7] shadow-rupal-xs" />
                    <span className="w-4 h-4 rounded-full bg-[#B3001B]" />
                  </div>
                  <p className="text-xs font-bold">Light Mode</p>
                  <p className={`text-[11px] ${theme === 'light' ? 'text-zinc-300' : 'text-zinc-500'}`}>
                    Crisp white &amp; canvas surfaces
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theme === 'light') onToggleTheme();
                  }}
                  className={`p-4 rounded-2xl text-left transition-all cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                      : 'bg-[#F5F5F7] text-[#0B0B0B] hover:opacity-90'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="w-4 h-4 rounded-full bg-[#0B0B0B]" />
                    <span className="w-4 h-4 rounded-full bg-[#1E1E24]" />
                    <span className="w-4 h-4 rounded-full bg-[#FF4D6A]" />
                  </div>
                  <p className="text-xs font-bold">Dark Mode</p>
                  <p className={`text-[11px] ${theme === 'dark' ? 'text-white/85' : 'text-zinc-500'}`}>
                    Obsidian tonal surfaces
                  </p>
                </button>
              </div>
            </div>
          )}

          {category === 'notifications' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Notifications</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Choose which alerts appear in your notification bell.
                </p>
              </div>

              <div className="space-y-2.5">
                {([
                  ['connections', 'Connection Requests', 'Invites and accepted connections'],
                  ['messages', 'Direct Messages', 'New unread chats and files'],
                  ['replies', 'Replies & Comments', 'Responses on your posts and comments'],
                  ['newPosts', 'New Community Posts', 'Fresh 2026–2027 posts from builders'],
                ] as Array<[keyof NotificationPrefs, string, string]>).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#F5F5F7] cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0B0B0B]">{title}</p>
                      <p className="text-xs text-zinc-500">{desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifPrefs[key]}
                      onChange={(e) => onUpdateNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                      className="w-4 h-4 shrink-0 accent-[#B3001B] cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {category === 'privacy' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Feed &amp; Privacy</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Control what topics shape your feed. Likes never jump posts while you read.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#0B0B0B]">Your Topics ({interests.length}/10)</p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_TOPICS.map((topic) => {
                    const selected = interests.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleInterest(topic)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#B3001B] text-white'
                            : 'bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B]'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
                <form onSubmit={handleAddCustomInterest} className="flex flex-col min-[360px]:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={newInterest}
                    onChange={(e) => setNewInterest(e.target.value)}
                    placeholder="Add custom topic..."
                    className="flex-1 min-w-0 px-3.5 py-2 text-xs rounded-xl bg-[#F5F5F7] outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </form>
              </div>

              <div className="p-4 rounded-2xl bg-[#F5F5F7] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0B0B0B]">Reset Feed Recommendations</p>
                  <p className="text-xs text-zinc-500">
                    Clear your saved interaction history so the feed starts fresh from your role and topics.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onResetFeedSignals();
                    setFeedResetDone(true);
                    window.setTimeout(() => setFeedResetDone(false), 3000);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{feedResetDone ? 'Reset Done' : 'Reset'}</span>
                </button>
              </div>
            </div>
          )}

          {category === 'security' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Security &amp; Account</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Account protection, password reset, and sign-out controls.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#F5F5F7] space-y-1.5">
                <p className="text-xs font-semibold text-zinc-500">Signed-in Email</p>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-[#0B0B0B] break-all">{userEmail || 'Not signed in'}</p>
                  {isEmailVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FDF2F4] text-[11px] font-semibold text-[#B3001B]">
                      <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Verified
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F5F5F7] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#0B0B0B]">Password Reset</p>
                  <p className="text-xs text-zinc-500">
                    Send a secure reset link to your email address.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSendPasswordReset}
                  disabled={resetSending || !userEmail}
                  className="px-4 py-2 rounded-xl bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  {resetSending ? 'Sending...' : 'Send Reset Link'}
                </button>
              </div>

              {securityMessage && (
                <p
                  role={securityMessage.isError ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${securityMessage.isError ? 'text-[#B3001B]' : 'text-[#0B0B0B]'}`}
                >
                  {securityMessage.text}
                </p>
              )}

              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer"
                  >
                    <Shield className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                    <span>Open Admin Dashboard</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenPartner}
                  className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-colors cursor-pointer"
                >
                  <Handshake className="w-4 h-4 text-[#B3001B]" aria-hidden="true" />
                  <span>Partner &amp; Pro</span>
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <PWAInstallButton variant="pill" />
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
