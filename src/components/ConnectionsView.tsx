import { useEffect, useState } from 'react';
import { Avatar } from './Avatar';
import { ROLE_LABELS, validateProfilePayload } from '../utils/platformLogic';
import type { ConnectionRecord, FeedPost, MemberProfile, UserRole } from '../types/platform';

interface ConnectionsViewProps {
  profile: MemberProfile;
  connections: ConnectionRecord[];
  bookmarkedPosts: FeedPost[];
  isSignedIn: boolean;
  onSaveProfile: (updated: MemberProfile) => Promise<void>;
  onRespondConnection: (connectionId: string, status: 'accepted' | 'declined') => Promise<void>;
  onRemoveConnection: (connectionId: string) => Promise<void>;
  onOpenPitch: (post: FeedPost) => void;
  onSignIn: () => void;
}

export function ConnectionsView({
  profile,
  connections,
  bookmarkedPosts,
  isSignedIn,
  onSaveProfile,
  onRespondConnection,
  onRemoveConnection,
  onOpenPitch,
  onSignIn,
}: ConnectionsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [role, setRole] = useState<UserRole>(profile.role);
  const [headline, setHeadline] = useState(profile.headline);
  const [bio, setBio] = useState(profile.bio);
  const [focus, setFocus] = useState(profile.focus);
  const [seeking, setSeeking] = useState(profile.seeking);
  const [offering, setOffering] = useState(profile.offering);
  const [location, setLocation] = useState(profile.location);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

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

  const incoming = connections.filter(
    (c) => c.status === 'pending' && c.toUserId === profile.userId,
  );
  const outgoing = connections.filter(
    (c) => c.status === 'pending' && c.fromUserId === profile.userId,
  );
  const accepted = connections.filter(
    (c) =>
      c.status === 'accepted' &&
      (c.fromUserId === profile.userId || c.toUserId === profile.userId),
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfilePayload({ displayName, handle, headline, bio });
    if (!check.ok) {
      setProfileError(check.error || 'Please review your profile.');
      return;
    }
    setProfileError('');
    setSaving(true);
    try {
      await onSaveProfile({
        ...profile,
        displayName: displayName.trim(),
        handle: handle.trim(),
        role,
        headline: headline.trim(),
        bio: bio.trim(),
        focus: focus.trim(),
        seeking: seeking.trim(),
        offering: offering.trim(),
        location: location.trim(),
        updatedAtMs: Date.now(),
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2600);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-8 items-start">
      {/* Left: Network lists */}
      <div className="lg:col-span-7 space-y-8">
        {!isSignedIn && (
          <div className="bg-[#0B0B0B] text-white p-5 rounded-xl flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-display font-bold text-sm">Previewing as Guest</p>
              <p className="text-xs text-zinc-300 mt-0.5">
                Sign in with Google to sync your profile, network, and saved pitches to the cloud.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] whitespace-nowrap cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        <section>
          <h2 className="font-display font-bold text-lg text-[#0B0B0B] mb-3">
            Incoming Requests <span className="text-sm font-normal text-zinc-500 tabular-nums">({incoming.length})</span>
          </h2>
          {incoming.length === 0 ? (
            <p className="text-sm text-zinc-500 border border-zinc-200 rounded-xl p-5">
              No pending invitations right now.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl">
              {incoming.map((conn) => (
                <div key={conn.connectionId} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={conn.fromName} role={conn.fromRole} size="md" />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B0B0B]">
                        {conn.fromName}
                        <span className="font-sans font-normal text-xs text-zinc-500 ml-2">
                          {ROLE_LABELS[conn.fromRole]}
                        </span>
                      </p>
                      {conn.note && <p className="text-xs text-zinc-600 mt-0.5">{conn.note}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRespondConnection(conn.connectionId, 'accepted')}
                      className="px-3.5 py-1.5 text-xs font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondConnection(conn.connectionId, 'declined')}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-display font-bold text-lg text-[#0B0B0B] mb-3">
            Connected Network <span className="text-sm font-normal text-zinc-500 tabular-nums">({accepted.length})</span>
          </h2>
          {accepted.length === 0 ? (
            <p className="text-sm text-zinc-500 border border-zinc-200 rounded-xl p-5">
              Accept an intro request or reach out to investors, founders, and beginners in People.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl">
              {accepted.map((conn) => {
                const otherName = conn.fromUserId === profile.userId ? conn.toName : conn.fromName;
                const otherRole = conn.fromUserId === profile.userId ? conn.toRole : conn.fromRole;
                return (
                  <div key={conn.connectionId} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={otherName} role={otherRole} size="md" />
                      <div>
                        <p className="font-display font-bold text-sm text-[#0B0B0B]">{otherName}</p>
                        <p className="text-xs text-zinc-500">{ROLE_LABELS[otherRole]} · Connected</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveConnection(conn.connectionId)}
                      className="text-xs text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {outgoing.length > 0 && (
          <section>
            <h2 className="font-display font-bold text-base text-[#0B0B0B] mb-3">
              Sent Requests <span className="text-sm font-normal text-zinc-500 tabular-nums">({outgoing.length})</span>
            </h2>
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl">
              {outgoing.map((conn) => (
                <div key={conn.connectionId} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={conn.toName} role={conn.toRole} size="sm" />
                    <div>
                      <p className="text-sm font-semibold text-[#0B0B0B]">{conn.toName}</p>
                      <p className="text-xs text-zinc-500">{ROLE_LABELS[conn.toRole]} · Pending</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveConnection(conn.connectionId)}
                    className="text-xs text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                  >
                    Withdraw
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="font-display font-bold text-lg text-[#0B0B0B] mb-3">
            Saved Pitches & Posts <span className="text-sm font-normal text-zinc-500 tabular-nums">({bookmarkedPosts.length})</span>
          </h2>
          {bookmarkedPosts.length === 0 ? (
            <p className="text-sm text-zinc-500 border border-zinc-200 rounded-xl p-5">
              Bookmark any post or pitch in the feed to revisit it here.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl">
              {bookmarkedPosts.map((post) => (
                <div key={post.postId} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-display font-bold text-[#0B0B0B] truncate">{post.title}</p>
                    <p className="text-xs text-zinc-500">
                      {post.authorName} · {ROLE_LABELS[post.authorRole]}
                      {post.fundingTarget ? ` · ${post.fundingTarget}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPitch(post)}
                    className="text-xs font-semibold text-[#B3001B] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right: My Profile & Role Switcher */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 border border-zinc-200 rounded-xl p-6 space-y-4 bg-white"
      >
        <div className="flex items-center gap-3 pb-3 border-b border-zinc-100">
          <Avatar name={displayName || profile.displayName} src={profile.avatarUrl} role={role} size="lg" />
          <div>
            <h2 className="font-display font-bold text-base text-[#0B0B0B]">Your Profile</h2>
            <p className="text-xs text-zinc-500">Switch roles anytime as your journey evolves.</p>
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#0B0B0B] mb-1.5">Role</span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
            {(['investor', 'founder', 'beginner'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  role === r ? 'bg-[#0B0B0B] text-white' : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-handle" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Handle
            </label>
            <input
              id="prof-handle"
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md font-mono focus:border-[#0B0B0B] outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-headline" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
            Headline
          </label>
          <input
            id="prof-headline"
            type="text"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
          />
        </div>

        <div>
          <label htmlFor="prof-bio" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
            Short Bio
          </label>
          <textarea
            id="prof-bio"
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-focus" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Focus Area
            </label>
            <input
              id="prof-focus"
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
            />
          </div>
          <div>
            <label htmlFor="prof-location" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Location
            </label>
            <input
              id="prof-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="prof-seeking" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
            Seeking
          </label>
          <input
            id="prof-seeking"
            type="text"
            value={seeking}
            onChange={(e) => setSeeking(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
          />
        </div>

        <div>
          <label htmlFor="prof-offering" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
            Offering
          </label>
          <input
            id="prof-offering"
            type="text"
            value={offering}
            onChange={(e) => setOffering(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-zinc-200 rounded-md focus:border-[#0B0B0B] outline-none"
          />
        </div>

        {profileError && <p role="alert" className="text-xs text-[#B3001B]">{profileError}</p>}
        {savedBanner && <p className="text-xs font-medium text-[#0B0B0B]">Profile saved.</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 text-sm font-semibold bg-[#0B0B0B] text-white rounded-md hover:bg-[#B3001B] transition-colors cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
