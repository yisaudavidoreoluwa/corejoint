import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  Check,
  Edit3,
  Image as ImageIcon,
  LogOut,
  MapPin,
  MessageCircle,
  Settings,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { PostCard } from './PostCard';
import { GENERATED_ASSETS } from '../data/seedData';
import {
  compressAvatarImageFile,
  compressCoverImageFile,
  isSafeMediaSrc,
} from '../utils/mediaUtils';
import {
  getConnectionStateForMember,
  isSafeHttpsUrl,
  ROLE_LABELS,
  validateProfilePayload,
} from '../utils/platformLogic';
import type {
  ConnectionRecord,
  ExternalComment,
  FeedPost,
  MemberProfile,
  PostComment,
  UserRole,
} from '../types/platform';

interface ProfileViewProps {
  member: MemberProfile;
  currentUser: MemberProfile;
  allPosts: FeedPost[];
  connections: ConnectionRecord[];
  likedIds: string[];
  bookmarkedIds: string[];
  commentsByPost: Record<string, PostComment[]>;
  isSignedIn: boolean;
  onBack: () => void;
  onSaveProfile: (
    updated: MemberProfile,
    mediaOptions?: { avatarBlobDataUrl?: string | null; coverBlobDataUrl?: string | null },
  ) => Promise<void>;
  onSendConnection: (target: MemberProfile, note: string) => Promise<void>;
  onRespondConnection: (connectionId: string, status: 'accepted' | 'declined') => Promise<void>;
  onToggleLike: (post: FeedPost) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (postId: string, body: string) => Promise<void>;
  onExpandComments: (postId: string) => void;
  onCollapseComments?: (postId: string) => void;
  onRoastPitch: (post: FeedPost) => void;
  onOpenAuth: () => void;
  onOpenOnboarding?: () => void;
  onMessageMember?: (member: MemberProfile) => void;
  onOpenDetail?: (post: FeedPost) => void;
  externalCommentsByPost?: Record<string, ExternalComment[]>;
  externalCommentsLoadingMap?: Record<string, boolean>;
  onSyncExternalComments?: (post: FeedPost) => void;
  onOpenSettings?: () => void;
  onSignOut?: () => void;
}

export function ProfileView({
  member,
  currentUser,
  allPosts,
  connections,
  likedIds,
  bookmarkedIds,
  commentsByPost,
  isSignedIn,
  onBack,
  onSaveProfile,
  onSendConnection,
  onRespondConnection,
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onExpandComments,
  onCollapseComments,
  onRoastPitch,
  onOpenAuth,
  onOpenOnboarding,
  onMessageMember,
  onOpenDetail,
  externalCommentsByPost = {},
  externalCommentsLoadingMap = {},
  onSyncExternalComments,
  onOpenSettings,
  onSignOut,
}: ProfileViewProps) {
  const isOwnProfile = member.userId === currentUser.userId;
  const [activeTab, setActiveTab] = useState<'posts' | 'pitches' | 'saved'>('posts');
  const [editing, setEditing] = useState(false);

  // Edit form state
  const [displayName, setDisplayName] = useState(member.displayName);
  const [handle, setHandle] = useState(member.handle);
  const [role, setRole] = useState<UserRole>(member.role);
  const [headline, setHeadline] = useState(member.headline);
  const [bio, setBio] = useState(member.bio);
  const [focus, setFocus] = useState(member.focus);
  const [location, setLocation] = useState(member.location);
  const [seeking, setSeeking] = useState(member.seeking);
  const [offering, setOffering] = useState(member.offering);
  const [coverUrlInput, setCoverUrlInput] = useState(member.coverUrl || '');
  const [pendingAvatarBlob, setPendingAvatarBlob] = useState<string | null | undefined>(undefined);
  const [pendingCoverBlob, setPendingCoverBlob] = useState<string | null | undefined>(undefined);
  const [uploadingMedia, setUploadingMedia] = useState<'avatar' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(member.displayName);
    setHandle(member.handle);
    setRole(member.role);
    setHeadline(member.headline);
    setBio(member.bio);
    setFocus(member.focus);
    setLocation(member.location);
    setSeeking(member.seeking);
    setOffering(member.offering);
    setCoverUrlInput(member.coverUrl || '');
    setPendingAvatarBlob(undefined);
    setPendingCoverBlob(undefined);
    setEditing(false);
    setEditError('');
    setActiveTab('posts');
  }, [member.userId, member.displayName, member.handle, member.role, member.headline, member.bio, member.focus, member.location, member.seeking, member.offering, member.coverUrl]);

  const memberPosts = useMemo(
    () => allPosts.filter((p) => p.authorId === member.userId),
    [allPosts, member.userId],
  );
  const memberPitches = useMemo(
    () => memberPosts.filter((p) => p.category === 'pitch'),
    [memberPosts],
  );
  const savedPosts = useMemo(
    () => (isOwnProfile ? allPosts.filter((p) => bookmarkedIds.includes(p.postId)) : []),
    [isOwnProfile, allPosts, bookmarkedIds],
  );

  const totalLikes = useMemo(
    () => memberPosts.reduce((sum, p) => sum + Math.max(0, p.likesCount || 0), 0),
    [memberPosts],
  );
  const totalReplies = useMemo(
    () =>
      memberPosts.reduce((sum, p) => {
        const liveLen = commentsByPost[p.postId]?.length ?? 0;
        return sum + Math.max(p.commentsCount || 0, liveLen);
      }, 0),
    [memberPosts, commentsByPost],
  );
  const acceptedCount = useMemo(
    () =>
      connections.filter(
        (c) =>
          c.status === 'accepted' &&
          (c.fromUserId === member.userId || c.toUserId === member.userId),
      ).length,
    [connections, member.userId],
  );

  const connState = getConnectionStateForMember(connections, currentUser.userId, member.userId);

  const displayedPosts =
    activeTab === 'pitches'
      ? memberPitches
      : activeTab === 'saved'
        ? savedPosts
        : memberPosts;

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError('');
    setUploadingMedia('avatar');
    try {
      const compressed = await compressAvatarImageFile(file);
      setPendingAvatarBlob(compressed.dataUrl);
      if (!editing) setEditing(true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to upload profile photo.');
    } finally {
      setUploadingMedia(null);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError('');
    setUploadingMedia('cover');
    try {
      const compressed = await compressCoverImageFile(file);
      setPendingCoverBlob(compressed.dataUrl);
      setCoverUrlInput('');
      if (!editing) setEditing(true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to upload cover image.');
    } finally {
      setUploadingMedia(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProfilePayload({ displayName, handle, headline, bio });
    if (!check.ok) {
      setEditError(check.error || 'Please check your profile details.');
      return;
    }
    const cleanCoverUrl = coverUrlInput.trim();
    if (cleanCoverUrl && !/^data:image\//i.test(cleanCoverUrl) && !isSafeHttpsUrl(cleanCoverUrl)) {
      setEditError('Cover image link must start with https://.');
      return;
    }
    setEditError('');
    setSaving(true);
    try {
      const nextAvatarUrl =
        pendingAvatarBlob === null
          ? ''
          : pendingAvatarBlob
            ? pendingAvatarBlob
            : member.avatarUrl;
      const nextCoverUrl =
        pendingCoverBlob === null
          ? ''
          : pendingCoverBlob
            ? pendingCoverBlob
            : cleanCoverUrl;
      await onSaveProfile(
        {
          ...member,
          displayName: displayName.trim(),
          handle: handle.trim(),
          role,
          headline: headline.trim(),
          bio: bio.trim(),
          focus: focus.trim(),
          location: location.trim(),
          seeking: seeking.trim(),
          offering: offering.trim(),
          avatarUrl: nextAvatarUrl,
          coverUrl: nextCoverUrl,
          hasCustomAvatar:
            pendingAvatarBlob === null ? false : pendingAvatarBlob ? true : member.hasCustomAvatar,
          hasCustomCover:
            pendingCoverBlob === null ? false : pendingCoverBlob ? true : member.hasCustomCover,
          updatedAtMs: Date.now(),
        },
        {
          avatarBlobDataUrl: pendingAvatarBlob,
          coverBlobDataUrl: pendingCoverBlob,
        },
      );
      setPendingAvatarBlob(undefined);
      setPendingCoverBlob(undefined);
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const defaultCover =
    member.role === 'investor'
      ? GENERATED_ASSETS.featuredPitchStudio
      : member.role === 'founder'
        ? GENERATED_ASSETS.pitchHardwareSensor
        : GENERATED_ASSETS.aiLabSculpture;

  const displayedCover =
    pendingCoverBlob === null
      ? defaultCover
      : pendingCoverBlob
        ? pendingCoverBlob
        : member.coverUrl && isSafeMediaSrc(member.coverUrl)
          ? member.coverUrl
          : defaultCover;
  const hasCustomDisplayedCover =
    pendingCoverBlob !== null && (Boolean(pendingCoverBlob) || Boolean(member.coverUrl));

  const displayedAvatar =
    pendingAvatarBlob === null
      ? ''
      : pendingAvatarBlob
        ? pendingAvatarBlob
        : member.avatarUrl;

  return (
    <div className="space-y-3 sm:space-y-6">
      {/* Top Return Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-xs font-semibold text-[#0B0B0B] shadow-rupal-sm hover:shadow-rupal-md transition-all cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back</span>
        </button>
        {isOwnProfile && onOpenOnboarding && (
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="px-3.5 py-2 rounded-full bg-white text-xs font-semibold text-zinc-600 shadow-rupal-sm hover:text-[#B3001B] transition-all cursor-pointer"
          >
            Onboarding
          </button>
        )}
      </div>

      {/* Elevated Hero Profile Card */}
      <section className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md overflow-hidden">
        {/* Cover Banner with optional owner upload overlay */}
        <div className="relative h-32 sm:h-48 bg-[#0B0B0B] overflow-hidden group">
          <img
            src={displayedCover}
            alt={`${member.displayName} cover`}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${
              hasCustomDisplayedCover ? 'opacity-90' : 'opacity-40'
            }`}
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0B0B0B]/85 via-[#0B0B0B]/25 to-transparent"
            aria-hidden="true"
          />
          {isOwnProfile && (
            <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleCoverFile}
                className="hidden"
                id="profile-cover-upload"
              />
              <label
                htmlFor="profile-cover-upload"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0B0B0B]/80 backdrop-blur-sm text-white text-[11px] font-semibold hover:bg-[#B3001B] transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{uploadingMedia === 'cover' ? 'Uploading...' : 'Change Cover'}</span>
              </label>
              {hasCustomDisplayedCover && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingCoverBlob(null);
                    setCoverUrlInput('');
                    if (!editing) setEditing(true);
                  }}
                  aria-label="Remove cover image"
                  className="p-1.5 rounded-full bg-[#0B0B0B]/80 backdrop-blur-sm text-white hover:bg-[#B3001B] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-3.5 sm:px-8 pb-5 sm:pb-8">
          {/* Avatar + Primary Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 -mt-10 sm:-mt-12 relative z-10">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0">
              <div className="w-full h-full rounded-full p-1 bg-white shadow-rupal-md flex items-center justify-center overflow-hidden">
                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                  <Avatar
                    name={member.displayName}
                    src={displayedAvatar}
                    role={member.role}
                    size="full"
                  />
                </div>
              </div>
              {isOwnProfile && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarFile}
                    className="hidden"
                    id="profile-avatar-upload"
                  />
                  <label
                    htmlFor="profile-avatar-upload"
                    aria-label="Upload profile photo"
                    className="absolute bottom-0 right-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#0B0B0B] text-white shadow-rupal-md flex items-center justify-center hover:bg-[#B3001B] transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  </label>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold shadow-rupal-dark hover:bg-[#B3001B] transition-all cursor-pointer"
                  >
                    {editing ? (
                      <>
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel Edit</span>
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit Profile</span>
                      </>
                    )}
                  </button>
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-all cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Settings</span>
                    </button>
                  )}
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#B3001B] shadow-rupal-xs hover:bg-[#B3001B] hover:text-white transition-all cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Log Out</span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  {connState.status === 'none' && (
                    <button
                      type="button"
                      onClick={() =>
                        onSendConnection(member, `Hi ${member.displayName.split(' ')[0]}, great meeting you on Core Joint!`)
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Connect</span>
                    </button>
                  )}
                  {connState.status === 'outgoing_pending' && (
                    <span className="px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 shadow-rupal-xs">
                      Request Sent
                    </span>
                  )}
                  {connState.status === 'accepted' && (
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] shadow-rupal-xs">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Connected</span>
                    </span>
                  )}
                  {connState.status === 'incoming_pending' && connState.record && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRespondConnection(connState.record!.connectionId, 'accepted')}
                        className="px-4 py-2 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] cursor-pointer"
                      >
                        Accept Intro
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondConnection(connState.record!.connectionId, 'declined')}
                        className="px-3.5 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 shadow-rupal-xs hover:text-[#0B0B0B] cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                  {onMessageMember && (
                    <button
                      type="button"
                      onClick={() => onMessageMember(member)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-[#0B0B0B] text-xs font-semibold shadow-rupal-xs hover:bg-[#0B0B0B] hover:text-white transition-all cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Message</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Identity Info */}
          <div className="mt-5 space-y-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B0B0B]">
                  {member.displayName}
                </h1>
                {member.isVerifiedMember && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B3001B]"
                    title="Verified by Rupal Technologies Limited"
                  >
                    <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Verified</span>
                  </span>
                )}
                <span
                  className={`text-xs font-semibold ${
                    member.role === 'investor' ? 'text-[#B3001B]' : 'text-zinc-600'
                  }`}
                >
                  {ROLE_LABELS[member.role]}
                </span>
                {member.userId.startsWith('seed_') && (
                  <span className="text-[11px] font-medium text-zinc-400">· Sample Profile</span>
                )}
                {member.userId.startsWith('web_') && (
                  <span className="text-[11px] font-medium text-zinc-400">· Community Profile</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 mt-1">
                <span className="font-mono">@{member.handle}</span>
                {member.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" aria-hidden="true" />
                    {member.location}
                  </span>
                )}
                {member.focus && <span>· {member.focus}</span>}
              </div>
            </div>

            {member.headline && (
              <p className="text-[15px] font-semibold text-[#0B0B0B]">{member.headline}</p>
            )}
            {member.bio && (
              <p className="text-sm text-zinc-600 leading-relaxed max-w-[68ch]">{member.bio}</p>
            )}
          </div>

          {/* Seeking / Offering Soft Elevated Cards */}
          <div className="grid sm:grid-cols-2 gap-4 mt-6">
            <div className="p-4 rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
                Seeking
              </p>
              <p className="text-sm font-medium text-[#0B0B0B]">
                {member.seeking || 'Thoughtful conversations and collaborations'}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F5F5F7] shadow-rupal-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
                Offering
              </p>
              <p className="text-sm font-medium text-[#0B0B0B]">
                {member.offering || 'Product feedback and fresh perspectives'}
              </p>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-4 gap-2 sm:gap-4 mt-4 sm:mt-6">
            <div className="p-2.5 sm:p-4 rounded-2xl bg-[#F5F5F7] sm:bg-white sm:shadow-rupal-sm text-center">
              <p className="font-display font-extrabold text-lg sm:text-2xl text-[#0B0B0B] tabular-nums">
                {memberPosts.length}
              </p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 truncate">Posts</p>
            </div>
            <div className="p-2.5 sm:p-4 rounded-2xl bg-[#F5F5F7] sm:bg-white sm:shadow-rupal-sm text-center">
              <p className="font-display font-extrabold text-lg sm:text-2xl text-[#B3001B] tabular-nums">
                {totalLikes}
              </p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 truncate">Upvotes</p>
            </div>
            <div className="p-2.5 sm:p-4 rounded-2xl bg-[#F5F5F7] sm:bg-white sm:shadow-rupal-sm text-center">
              <p className="font-display font-extrabold text-lg sm:text-2xl text-[#0B0B0B] tabular-nums">
                {totalReplies}
              </p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 truncate">Replies</p>
            </div>
            <div className="p-2.5 sm:p-4 rounded-2xl bg-[#F5F5F7] sm:bg-white sm:shadow-rupal-sm text-center">
              <p className="font-display font-extrabold text-lg sm:text-2xl text-[#0B0B0B] tabular-nums">
                {acceptedCount}
              </p>
              <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 truncate">Links</p>
            </div>
          </div>
        </div>
      </section>

      {/* Inline Edit Profile Drawer */}
      {isOwnProfile && editing && (
        <form
          onSubmit={handleSaveEdit}
          className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-md p-4 sm:p-8 space-y-4 sm:space-y-5 animate-rupal-fade-up"
        >
          <div>
            <h2 className="font-display font-bold text-lg text-[#0B0B0B]">Edit Profile & Photos</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Changes sync live to your public Core Joint profile.
            </p>
          </div>

          {/* Photo & Cover Controls */}
          <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#F5F5F7]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={displayName || member.displayName} src={displayedAvatar} role={role} size="md" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0B0B0B]">Profile Photo</p>
                  <p className="text-[11px] text-zinc-500 truncate">JPG, PNG, WebP · Auto-sized</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <label
                  htmlFor="profile-avatar-upload"
                  className="px-3 py-1.5 rounded-xl bg-white text-[11px] font-semibold text-[#0B0B0B] shadow-rupal-xs hover:text-[#B3001B] cursor-pointer"
                >
                  {uploadingMedia === 'avatar' ? 'Wait...' : 'Upload'}
                </label>
                {displayedAvatar && (
                  <button
                    type="button"
                    onClick={() => setPendingAvatarBlob(null)}
                    className="p-1.5 rounded-xl bg-white text-zinc-500 hover:text-[#B3001B] shadow-rupal-xs cursor-pointer"
                    aria-label="Remove profile photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B0B0B]">
                  <ImageIcon className="w-3.5 h-3.5 text-[#B3001B]" aria-hidden="true" />
                  Cover Banner
                </span>
                <label
                  htmlFor="profile-cover-upload"
                  className="text-[11px] font-semibold text-[#B3001B] hover:underline cursor-pointer"
                >
                  {uploadingMedia === 'cover' ? 'Uploading...' : 'Upload file'}
                </label>
              </div>
              <input
                type="url"
                value={coverUrlInput}
                onChange={(e) => {
                  setPendingCoverBlob(undefined);
                  setCoverUrlInput(e.target.value);
                }}
                placeholder="Or paste https:// cover image URL"
                className="w-full px-3 py-2 rounded-xl bg-white text-xs text-[#0B0B0B] shadow-rupal-xs outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 p-1.5 bg-[#F5F5F7] rounded-2xl shadow-rupal-xs">
            {(['investor', 'founder', 'beginner'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  role === r
                    ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                    : 'text-zinc-600 hover:text-[#0B0B0B]'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Display Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Handle</span>
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm font-mono text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#0B0B0B]">Headline</span>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#0B0B0B]">Bio</span>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all resize-none"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Focus Area</span>
              <input
                type="text"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Location</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Seeking</span>
              <input
                type="text"
                value={seeking}
                onChange={(e) => setSeeking(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#0B0B0B]">Offering</span>
              <input
                type="text"
                value={offering}
                onChange={(e) => setOffering(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-sm text-[#0B0B0B] shadow-rupal-xs outline-none focus:bg-white focus:shadow-rupal-sm transition-all"
              />
            </label>
          </div>

          {editError && <p role="alert" className="text-xs font-medium text-[#B3001B]">{editError}</p>}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-zinc-600 shadow-rupal-xs hover:text-[#0B0B0B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Profile Content Tabs */}
      <div>
        <div className="flex items-center gap-1 p-1 sm:p-1.5 bg-white rounded-2xl shadow-rupal-sm w-fit max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'posts'
                ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                : 'text-zinc-600 hover:text-[#0B0B0B]'
            }`}
          >
            Posts ({memberPosts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pitches')}
            className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'pitches'
                ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                : 'text-zinc-600 hover:text-[#0B0B0B]'
            }`}
          >
            Pitches ({memberPitches.length})
          </button>
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'saved'
                  ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
                  : 'text-zinc-600 hover:text-[#0B0B0B]'
              }`}
            >
              Saved ({savedPosts.length})
            </button>
          )}
        </div>
      </div>

      {/* Posts Stream */}
      {displayedPosts.length === 0 ? (
        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm py-12 px-4 sm:px-6 text-center space-y-2">
          <p className="font-display font-bold text-base text-[#0B0B0B]">
            {activeTab === 'saved'
              ? 'No saved posts yet'
              : activeTab === 'pitches'
                ? 'No pitches published yet'
                : 'No posts yet'}
          </p>
          <p className="text-sm text-zinc-500">
            {isOwnProfile
              ? activeTab === 'saved'
                ? 'Bookmark any post or pitch to revisit it from your profile.'
                : 'Publish an update, pitch, or beginner question to populate your profile.'
              : `${member.displayName} has not shared any items in this tab yet.`}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 sm:space-y-5">
          {displayedPosts.map((post) => (
            <PostCard
              key={post.postId}
              post={post}
              isLiked={likedIds.includes(post.postId)}
              isBookmarked={bookmarkedIds.includes(post.postId)}
              comments={commentsByPost[post.postId] || []}
              currentUserId={currentUser.userId}
              currentUserRole={currentUser.role}
              connectionStatus={connState.status}
              onToggleLike={onToggleLike}
              onToggleBookmark={onToggleBookmark}
              onAddComment={onAddComment}
              onExpandComments={onExpandComments}
              onCollapseComments={onCollapseComments}
              onRoastPitch={onRoastPitch}
              onOpenDetail={onOpenDetail}
              externalComments={externalCommentsByPost[post.postId] || []}
              externalCommentsLoading={Boolean(externalCommentsLoadingMap[post.postId])}
              onSyncExternalComments={onSyncExternalComments}
            />
          ))}
        </div>
      )}
    </div>
  );
}
