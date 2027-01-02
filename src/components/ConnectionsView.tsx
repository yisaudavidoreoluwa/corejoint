import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, UserPlus } from 'lucide-react';
import { Avatar } from './Avatar';
import {
  getConnectionStateForMember,
  ROLE_LABELS,
  validateProfilePayload,
} from '../utils/platformLogic';
import type { ConnectionRecord, FeedPost, MemberProfile, UserRole } from '../types/platform';

interface ConnectionsViewProps {
  profile: MemberProfile;
  connections: ConnectionRecord[];
  bookmarkedPosts: FeedPost[];
  discoverMembers?: MemberProfile[];
  isSignedIn: boolean;
  onSaveProfile: (updated: MemberProfile) => Promise<void>;
  onSendConnection?: (member: MemberProfile, note: string) => Promise<void>;
  onRespondConnection: (connectionId: string, status: 'accepted' | 'declined') => Promise<void>;
  onRemoveConnection: (connectionId: string) => Promise<void>;
  onOpenPitch: (post: FeedPost) => void;
  onSignIn: () => void;
  onOpenProfile?: (userId: string) => void;
  onMessageUserId?: (userId: string) => void;
}

export function ConnectionsView({
  profile,
  connections,
  bookmarkedPosts,
  discoverMembers = [],
  isSignedIn,
  onSaveProfile,
  onSendConnection,
  onRespondConnection,
  onRemoveConnection,
  onOpenPitch,
  onSignIn,
  onOpenProfile,
  onMessageUserId,
}: ConnectionsViewProps) {
  const [discoverRole, setDiscoverRole] = useState<UserRole | 'all'>('all');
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

  const filteredDiscoverMembers = useMemo(() => {
    return discoverMembers
      .filter((m) => m.userId !== profile.userId)
      .filter((m) => (discoverRole === 'all' ? true : m.role === discoverRole));
  }, [discoverMembers, profile.userId, discoverRole]);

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
    <div className="grid lg:grid-cols-12 gap-3 sm:gap-7 items-start">
      {/* Left: Network lists */}
      <div className="lg:col-span-7 space-y-3 sm:space-y-7">
        {!isSignedIn && (
          <div className="bg-[#0B0B0B] text-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl shadow-rupal-dark flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <div>
              <p className="font-display font-bold text-sm">Previewing as Guest</p>
              <p className="text-xs text-zinc-300 mt-0.5">
                Sign in with Google to sync your profile, network, and saved pitches to the cloud.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] whitespace-nowrap cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        <section className="space-y-3">
          <h2 className="font-display font-bold text-lg text-[#0B0B0B]">
            Incoming Requests <span className="text-sm font-normal text-zinc-500 tabular-nums">({incoming.length})</span>
          </h2>
          {incoming.length === 0 ? (
            <p className="text-sm text-zinc-500 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6">
              No pending invitations right now.
            </p>
          ) : (
            <div className="space-y-3">
              {incoming.map((conn) => (
                <div key={conn.connectionId} className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(conn.fromUserId)}
                    className={`flex items-center gap-3 min-w-0 text-left ${onOpenProfile ? 'cursor-pointer group' : ''}`}
                  >
                    <Avatar name={conn.fromName} role={conn.fromRole} size="md" />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B0B0B] group-hover:text-[#B3001B] transition-colors">
                        {conn.fromName}
                        <span className="font-sans font-normal text-xs text-zinc-500 ml-2">
                          {ROLE_LABELS[conn.fromRole]}
                        </span>
                      </p>
                      {conn.note && <p className="text-xs text-zinc-600 mt-0.5">{conn.note}</p>}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRespondConnection(conn.connectionId, 'accepted')}
                      className="px-4 py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondConnection(conn.connectionId, 'declined')}
                      className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#F5F5F7] text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-display font-bold text-lg text-[#0B0B0B]">
            Connected Network <span className="text-sm font-normal text-zinc-500 tabular-nums">({accepted.length})</span>
          </h2>
          {accepted.length === 0 ? (
            <p className="text-sm text-zinc-500 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6">
              Accept an intro request or reach out to investors, founders, and beginners in People.
            </p>
          ) : (
            <div className="space-y-3">
              {accepted.map((conn) => {
                const otherId = conn.fromUserId === profile.userId ? conn.toUserId : conn.fromUserId;
                const otherName = conn.fromUserId === profile.userId ? conn.toName : conn.fromName;
                const otherRole = conn.fromUserId === profile.userId ? conn.toRole : conn.fromRole;
                return (
                  <div key={conn.connectionId} className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(otherId)}
                      className={`flex items-center gap-3 min-w-0 flex-1 text-left ${onOpenProfile ? 'cursor-pointer group' : ''}`}
                    >
                      <Avatar name={otherName} role={otherRole} size="md" />
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">{otherName}</p>
                        <p className="text-xs text-zinc-500 truncate">{ROLE_LABELS[otherRole]} · Connected</p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {onMessageUserId && (
                        <button
                          type="button"
                          onClick={() => onMessageUserId(otherId)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] transition-colors cursor-pointer"
                        >
                          Message
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveConnection(conn.connectionId)}
                        className="px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-medium text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {outgoing.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display font-bold text-base text-[#0B0B0B]">
              Sent Requests <span className="text-sm font-normal text-zinc-500 tabular-nums">({outgoing.length})</span>
            </h2>
            <div className="space-y-3">
              {outgoing.map((conn) => (
                <div key={conn.connectionId} className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(conn.toUserId)}
                    className={`flex items-center gap-3 min-w-0 flex-1 text-left ${onOpenProfile ? 'cursor-pointer group' : ''}`}
                  >
                    <Avatar name={conn.toName} role={conn.toRole} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">{conn.toName}</p>
                      <p className="text-xs text-zinc-500 truncate">{ROLE_LABELS[conn.toRole]} · Pending</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveConnection(conn.connectionId)}
                    className="px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-medium text-zinc-500 hover:text-[#B3001B] cursor-pointer"
                  >
                    Withdraw
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-lg text-[#0B0B0B]">
              Discover People <span className="text-sm font-normal text-zinc-500 tabular-nums">({filteredDiscoverMembers.length})</span>
            </h2>
            <div className="flex items-center gap-1 p-1 bg-white rounded-2xl shadow-rupal-xs max-w-full overflow-x-auto no-scrollbar">
              {([
                ['all', 'Everyone'],
                ['founder', 'Founders'],
                ['investor', 'Investors'],
                ['beginner', 'Beginners'],
              ] as Array<[UserRole | 'all', string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDiscoverRole(val)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                    discoverRole === val
                      ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                      : 'text-zinc-600 hover:text-[#0B0B0B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredDiscoverMembers.length === 0 ? (
            <p className="text-sm text-zinc-500 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6">
              No community members match this role filter yet.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {filteredDiscoverMembers.map((member) => {
                const connState = getConnectionStateForMember(connections, profile.userId, member.userId);
                const isSample = member.userId.startsWith('seed_');
                const isCommunity = member.userId.startsWith('web_');
                return (
                  <div
                    key={member.userId}
                    className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm hover:shadow-rupal-md transition-shadow p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(member.userId)}
                        className="flex items-center gap-3 text-left w-full min-w-0 cursor-pointer group"
                      >
                        <Avatar
                          name={member.displayName}
                          src={member.avatarUrl}
                          role={member.role}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-display font-bold text-sm text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                            {member.displayName}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            <span className={member.role === 'investor' ? 'font-semibold text-[#B3001B]' : 'font-medium'}>
                              {ROLE_LABELS[member.role]}
                            </span>
                            {isSample && <span> · Sample</span>}
                            {isCommunity && <span> · Community</span>}
                          </p>
                        </div>
                      </button>
                      <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                        {member.headline || member.focus}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenProfile && (
                          <button
                            type="button"
                            onClick={() => onOpenProfile(member.userId)}
                            className="text-xs font-semibold text-zinc-600 hover:text-[#0B0B0B] cursor-pointer"
                          >
                            View Profile
                          </button>
                        )}
                        {onMessageUserId && (
                          <button
                            type="button"
                            onClick={() => onMessageUserId(member.userId)}
                            aria-label={`Message ${member.displayName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F5F5F7] text-[11px] font-semibold text-[#0B0B0B] hover:bg-[#B3001B] hover:text-white transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" aria-hidden="true" />
                            <span>Message</span>
                          </button>
                        )}
                      </div>

                      {connState.status === 'none' && onSendConnection && (
                        <button
                          type="button"
                          onClick={() => onSendConnection(member, `Hi ${member.displayName}, glad to connect on Core Joint.`)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0B0B0B] text-white text-[11px] font-semibold hover:bg-[#B3001B] transition-colors shrink-0 cursor-pointer"
                        >
                          <UserPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Connect</span>
                        </button>
                      )}
                      {connState.status === 'outgoing_pending' && (
                        <span className="text-[11px] text-zinc-500 whitespace-nowrap">Pending</span>
                      )}
                      {connState.status === 'accepted' && (
                        <span className="text-[11px] font-semibold text-[#B3001B] whitespace-nowrap">Connected</span>
                      )}
                      {connState.status === 'incoming_pending' && connState.record && (
                        <button
                          type="button"
                          onClick={() => onRespondConnection(connState.record!.connectionId, 'accepted')}
                          className="px-3 py-1.5 rounded-xl bg-[#B3001B] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Accept
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-display font-bold text-lg text-[#0B0B0B]">
            Saved Pitches &amp; Posts <span className="text-sm font-normal text-zinc-500 tabular-nums">({bookmarkedPosts.length})</span>
          </h2>
          {bookmarkedPosts.length === 0 ? (
            <p className="text-sm text-zinc-500 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-6">
              Bookmark any post or pitch in the feed to revisit it here.
            </p>
          ) : (
            <div className="space-y-3">
              {bookmarkedPosts.map((post) => (
                <div key={post.postId} className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-display font-bold text-[#0B0B0B] truncate">{post.title}</p>
                    <p className="text-xs text-zinc-500 truncate">
                      {post.authorName} · {ROLE_LABELS[post.authorRole]}
                      {post.fundingTarget ? ` · ${post.fundingTarget}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPitch(post)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all whitespace-nowrap cursor-pointer"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right: Quick Profile Editor */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md p-4 sm:p-7 space-y-4"
      >
        <div className="flex items-center justify-between gap-3 pb-1">
          <div className="flex items-center gap-3">
            <Avatar name={displayName || profile.displayName} src={profile.avatarUrl} role={role} size="lg" />
            <div>
              <h2 className="font-display font-bold text-base text-[#0B0B0B]">Your Profile</h2>
              <p className="text-xs text-zinc-500">Switch roles anytime.</p>
            </div>
          </div>
          {onOpenProfile && (
            <button
              type="button"
              onClick={() => onOpenProfile(profile.userId)}
              className="text-xs font-semibold text-[#B3001B] hover:underline whitespace-nowrap cursor-pointer"
            >
              Full View
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#F5F5F7] rounded-2xl shadow-rupal-xs">
          {(['investor', 'founder', 'beginner'] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                role === r ? 'bg-[#0B0B0B] text-white shadow-rupal-sm' : 'text-zinc-600 hover:text-[#0B0B0B]'
              }`}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none resize-none transition-all"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-focus" className="block text-xs font-semibold text-[#0B0B0B] mb-1">
              Focus Area
            </label>
            <input
              id="prof-focus"
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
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
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[#F5F5F7] shadow-rupal-xs focus:bg-white focus:shadow-rupal-sm outline-none transition-all"
          />
        </div>

        {profileError && <p role="alert" className="text-xs text-[#B3001B]">{profileError}</p>}
        {savedBanner && <p className="text-xs font-semibold text-[#0B0B0B]">Profile saved.</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 text-sm font-semibold bg-[#0B0B0B] text-white rounded-2xl shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
