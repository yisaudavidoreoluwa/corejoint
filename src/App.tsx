import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Flame,
  Home,
  LogIn,
  LogOut,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  SEED_AI_HISTORY,
  SEED_COMMENTS,
  SEED_CONNECTIONS,
  SEED_MEMBERS,
  SEED_POSTS,
} from './data/seedData';
import {
  createCloudComment,
  createCloudConnection,
  createCloudPost,
  deleteCloudAiOutput,
  deleteCloudConnection,
  ensureUserProfileAndAccount,
  fetchCloudAiOutputs,
  fetchCloudComments,
  fetchCloudConnections,
  fetchCloudMembers,
  fetchCloudPosts,
  respondCloudConnection,
  saveBookmarksCloud,
  saveCloudAiOutput,
  toggleCloudLike,
  updateCloudProfile,
} from './services/firestoreService';
import {
  computeCommunityStats,
  filterPosts,
  getConnectionStateForMember,
  makeConnectionId,
  makeSafeId,
  ROLE_LABELS,
} from './utils/platformLogic';
import { BrandMark } from './components/BrandMark';
import { Avatar } from './components/Avatar';
import { PostCard } from './components/PostCard';
import { ComposerModal } from './components/ComposerModal';
import { AiLabView } from './components/AiLabView';
import { PeopleView } from './components/PeopleView';
import { PitchesView } from './components/PitchesView';
import { ConnectionsView } from './components/ConnectionsView';
import { RoastModal } from './components/RoastModal';
import type {
  AiLabMode,
  AiLabRecord,
  AppView,
  ConnectionRecord,
  FeedPost,
  FundingStage,
  MemberProfile,
  PostCategory,
  PostComment,
} from './types/platform';

const GUEST_PROFILE: MemberProfile = {
  userId: 'guest_user',
  visibility: 'public',
  displayName: 'Guest Builder',
  handle: 'guest_rupal',
  role: 'founder',
  headline: 'Exploring Rupal network',
  bio: 'Sign in with Google to publish and sync your network across devices.',
  focus: 'Startups & Software',
  seeking: 'Investors, co-builders, and mentors',
  offering: 'Fresh product feedback',
  location: 'Global',
  avatarUrl: '',
  createdAtMs: Date.now(),
  updatedAtMs: Date.now(),
};

const NAV_ITEMS: { id: AppView; label: string; icon: typeof Home }[] = [
  { id: 'feed', label: 'Feed', icon: Home },
  { id: 'pitches', label: 'Pitches', icon: Rocket },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ai-lab', label: 'AI Lab', icon: Sparkles },
  { id: 'connections', label: 'Network', icon: UserCheck },
];

const FEED_TABS: { value: PostCategory | 'all'; label: string; shortLabel?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pitch', label: 'Pitches' },
  { value: 'build_log', label: 'Build Logs', shortLabel: 'Logs' },
  { value: 'question', label: 'Beginner Q&A', shortLabel: 'Q&A' },
  { value: 'thesis', label: 'Theses' },
];

const VIEW_TITLES: Record<AppView, string> = {
  feed: 'Feed',
  pitches: 'Pitches',
  people: 'People',
  'ai-lab': 'AI Lab',
  connections: 'Network & Profile',
};

const LOCAL_KEY = 'rupal_guest_state_v1';

function readGuestState(): {
  profile?: MemberProfile;
  posts?: FeedPost[];
  comments?: Record<string, PostComment[]>;
  likedIds?: string[];
  bookmarkedIds?: string[];
  connections?: ConnectionRecord[];
  aiHistory?: AiLabRecord[];
} {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [feedCategory, setFeedCategory] = useState<PostCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [profile, setProfile] = useState<MemberProfile>(GUEST_PROFILE);
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [members, setMembers] = useState<MemberProfile[]>(SEED_MEMBERS);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>(SEED_COMMENTS);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [connections, setConnections] = useState<ConnectionRecord[]>(SEED_CONNECTIONS);
  const [aiHistory, setAiHistory] = useState<AiLabRecord[]>(SEED_AI_HISTORY);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerCategory, setComposerCategory] = useState<PostCategory>('pitch');
  const [composerPrefill, setComposerPrefill] = useState<{
    title?: string;
    body?: string;
    category?: PostCategory;
    tags?: string;
  } | null>(null);
  const [roastTarget, setRoastTarget] = useState<FeedPost | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'default' | 'error' } | null>(null);

  const showNotice = (text: string, tone: 'default' | 'error' = 'default') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Load saved guest state on mount before auth resolves
  useEffect(() => {
    const saved = readGuestState();
    if (saved.profile) setProfile(saved.profile);
    if (saved.posts && saved.posts.length > 0) setPosts(saved.posts);
    if (saved.comments) setCommentsByPost(saved.comments);
    if (saved.likedIds) setLikedIds(saved.likedIds);
    if (saved.bookmarkedIds) setBookmarkedIds(saved.bookmarkedIds);
    if (saved.connections) setConnections(saved.connections);
    if (saved.aiHistory) setAiHistory(saved.aiHistory);
  }, []);

  // Persist guest preview state locally only when signed out
  useEffect(() => {
    if (!authReady || firebaseUser) return;
    try {
      window.localStorage.setItem(
        LOCAL_KEY,
        JSON.stringify({
          profile,
          posts,
          comments: commentsByPost,
          likedIds,
          bookmarkedIds,
          connections,
          aiHistory,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [authReady, firebaseUser, profile, posts, commentsByPost, likedIds, bookmarkedIds, connections, aiHistory]);

  // Firebase Auth listener and cloud sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAuthReady(true);
        return;
      }

      try {
        const [{ profile: userProf, bookmarkedPostIds }, cloudPosts, cloudMembers, cloudConns, cloudAi] =
          await Promise.all([
            ensureUserProfileAndAccount({
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || 'Rupal Builder',
              photoURL: user.photoURL || '',
            }),
            fetchCloudPosts(),
            fetchCloudMembers(),
            fetchCloudConnections(user.uid),
            fetchCloudAiOutputs(user.uid),
          ]);

        setProfile(userProf);
        setBookmarkedIds(bookmarkedPostIds);

        const cloudPostIds = new Set(cloudPosts.map((p) => p.postId));
        setPosts([...cloudPosts, ...SEED_POSTS.filter((p) => !cloudPostIds.has(p.postId))]);

        const cloudMemberIds = new Set(cloudMembers.map((m) => m.userId));
        setMembers([...cloudMembers, ...SEED_MEMBERS.filter((m) => !cloudMemberIds.has(m.userId))]);

        setConnections(cloudConns);
        setAiHistory(cloudAi);
      } catch (err) {
        showNotice(
          err instanceof Error ? 'Connected account loaded with partial sync.' : 'Cloud sync issue.',
          'error',
        );
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  const stats = useMemo(
    () => computeCommunityStats(posts, members, connections, profile.userId),
    [posts, members, connections, profile.userId],
  );

  const filteredFeed = useMemo(
    () => filterPosts(posts, feedCategory, searchQuery),
    [posts, feedCategory, searchQuery],
  );

  const featuredPitch = useMemo(() => {
    const pitches = posts.filter((p) => p.category === 'pitch');
    const topFeedId = filteredFeed[0]?.postId;
    return pitches.find((p) => p.postId !== topFeedId) || pitches[0] || null;
  }, [posts, filteredFeed]);

  const suggestedMembers = useMemo(
    () =>
      members
        .filter((m) => m.userId !== profile.userId)
        .filter((m) => getConnectionStateForMember(connections, profile.userId, m.userId).status === 'none')
        .sort((a, b) => {
          const topAuthorId = filteredFeed[0]?.authorId;
          if (a.userId === topAuthorId) return 1;
          if (b.userId === topAuthorId) return -1;
          return 0;
        })
        .slice(0, 3),
    [members, connections, profile.userId, filteredFeed],
  );

  const bookmarkedPosts = useMemo(
    () => posts.filter((p) => bookmarkedIds.includes(p.postId)),
    [posts, bookmarkedIds],
  );

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showNotice('Signed in with Google. Cloud sync active.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled.';
      if (!msg.includes('popup-closed')) {
        showNotice(msg, 'error');
      }
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setProfile(GUEST_PROFILE);
    setPosts(SEED_POSTS);
    setMembers(SEED_MEMBERS);
    setCommentsByPost(SEED_COMMENTS);
    setConnections(SEED_CONNECTIONS);
    setAiHistory(SEED_AI_HISTORY);
    setLikedIds([]);
    setBookmarkedIds([]);
    showNotice('Signed out. Viewing guest preview.');
  };

  const handleOpenComposer = (
    category: PostCategory = 'pitch',
    prefill?: { title?: string; body?: string; category?: PostCategory; tags?: string } | null,
  ) => {
    setComposerCategory(category);
    setComposerPrefill(prefill ?? null);
    setComposerOpen(true);
  };

  const handlePublishPost = async (payload: {
    category: PostCategory;
    title: string;
    body: string;
    codeSnippet: string;
    tags: string[];
    stage: FundingStage;
    fundingTarget: string;
    traction: string;
    imageUrl: string;
  }) => {
    if (firebaseUser) {
      const created = await createCloudPost(profile, payload);
      setPosts((prev) => [created, ...prev]);
      showNotice('Published to Rupal.');
    } else {
      const now = Date.now();
      const localPost: FeedPost = {
        postId: makeSafeId('local'),
        visibility: 'public',
        authorId: profile.userId,
        authorName: profile.displayName,
        authorRole: profile.role,
        authorHeadline: profile.headline,
        authorAvatarUrl: profile.avatarUrl,
        category: payload.category,
        title: payload.title,
        body: payload.body,
        codeSnippet: payload.codeSnippet,
        tags: payload.tags,
        stage: payload.stage,
        fundingTarget: payload.fundingTarget,
        traction: payload.traction,
        imageUrl: payload.imageUrl,
        likesCount: 0,
        commentsCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
        source: 'local',
      };
      setPosts((prev) => [localPost, ...prev]);
      showNotice('Posted locally. Sign in to share with the cloud network.');
    }
    setActiveView('feed');
    setFeedCategory('all');
  };

  const handleToggleLike = async (post: FeedPost) => {
    const alreadyLiked = likedIds.includes(post.postId);
    const shouldLike = !alreadyLiked;

    setLikedIds((prev) =>
      shouldLike ? [...prev, post.postId] : prev.filter((id) => id !== post.postId),
    );
    setPosts((prev) =>
      prev.map((p) =>
        p.postId === post.postId
          ? { ...p, likesCount: Math.max(0, p.likesCount + (shouldLike ? 1 : -1)) }
          : p,
      ),
    );

    if (firebaseUser && post.source === 'cloud') {
      try {
        await toggleCloudLike(post.postId, firebaseUser.uid, shouldLike);
      } catch (err) {
        // Revert optimistic update on failure
        setLikedIds((prev) =>
          shouldLike ? prev.filter((id) => id !== post.postId) : [...prev, post.postId],
        );
        setPosts((prev) =>
          prev.map((p) =>
            p.postId === post.postId
              ? { ...p, likesCount: Math.max(0, p.likesCount + (shouldLike ? -1 : 1)) }
              : p,
          ),
        );
        showNotice(err instanceof Error ? err.message : 'Unable to update upvote.', 'error');
      }
    }
  };

  const handleToggleBookmark = async (postId: string) => {
    const exists = bookmarkedIds.includes(postId);
    const next = exists ? bookmarkedIds.filter((id) => id !== postId) : [...bookmarkedIds, postId];
    setBookmarkedIds(next);
    if (firebaseUser) {
      try {
        await saveBookmarksCloud(firebaseUser.uid, firebaseUser.email || '', next);
      } catch (err) {
        setBookmarkedIds(bookmarkedIds);
        showNotice(err instanceof Error ? err.message : 'Unable to save bookmark.', 'error');
      }
    }
  };

  const handleExpandComments = async (postId: string) => {
    const post = posts.find((p) => p.postId === postId);
    if (firebaseUser && post?.source === 'cloud' && !commentsByPost[postId]) {
      try {
        const list = await fetchCloudComments(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to load replies.', 'error');
      }
    }
  };

  const handleAddComment = async (postId: string, body: string) => {
    const post = posts.find((p) => p.postId === postId);
    if (firebaseUser && post?.source === 'cloud') {
      const created = await createCloudComment(postId, profile, body);
      setCommentsByPost((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), created] }));
      setPosts((prev) =>
        prev.map((p) => (p.postId === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
      );
      return;
    }

    const localComment: PostComment = {
      commentId: makeSafeId('cmt'),
      postId,
      authorId: profile.userId,
      authorName: profile.displayName,
      authorRole: profile.role,
      body,
      createdAtMs: Date.now(),
    };
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] || []), localComment],
    }));
    setPosts((prev) =>
      prev.map((p) => (p.postId === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
    );
  };

  const handleSendConnection = async (target: MemberProfile, note: string) => {
    const existing = getConnectionStateForMember(connections, profile.userId, target.userId);
    if (existing.status !== 'none') return;

    const isSeedTarget = target.userId.startsWith('seed_');
    if (firebaseUser && !isSeedTarget) {
      try {
        const created = await createCloudConnection(profile, target, note);
        setConnections((prev) => [created, ...prev]);
        showNotice(`Intro request sent to ${target.displayName}.`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to send request.', 'error');
      }
      return;
    }

    const now = Date.now();
    const record: ConnectionRecord = {
      connectionId: makeConnectionId(profile.userId, target.userId),
      fromUserId: profile.userId,
      toUserId: target.userId,
      fromName: profile.displayName,
      fromRole: profile.role,
      toName: target.displayName,
      toRole: target.role,
      note,
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };
    setConnections((prev) => [record, ...prev]);
    showNotice(`Intro request sent to ${target.displayName}.`);
  };

  const handleConnectFromPost = async (post: FeedPost) => {
    const member = members.find((m) => m.userId === post.authorId);
    if (member) {
      await handleSendConnection(member, `Loved your post "${post.title.slice(0, 60)}" on Rupal.`);
    }
  };

  const handleRespondConnection = async (connectionId: string, status: 'accepted' | 'declined') => {
    const isSeed = connectionId.includes('seed_');
    if (firebaseUser && !isSeed) {
      try {
        await respondCloudConnection(connectionId, status);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to update connection.', 'error');
        return;
      }
    }
    setConnections((prev) =>
      prev.map((c) => (c.connectionId === connectionId ? { ...c, status, updatedAtMs: Date.now() } : c)),
    );
    showNotice(status === 'accepted' ? 'Connection accepted.' : 'Request declined.');
  };

  const handleRemoveConnection = async (connectionId: string) => {
    const isSeed = connectionId.includes('seed_');
    if (firebaseUser && !isSeed) {
      try {
        await deleteCloudConnection(connectionId);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to remove connection.', 'error');
        return;
      }
    }
    setConnections((prev) => prev.filter((c) => c.connectionId !== connectionId));
  };

  const handleSaveProfile = async (updated: MemberProfile) => {
    if (firebaseUser) {
      await updateCloudProfile(updated);
    }
    setProfile(updated);
    setMembers((prev) => {
      const idx = prev.findIndex((m) => m.userId === updated.userId);
      if (idx === -1) return [updated, ...prev];
      return prev.map((m) => (m.userId === updated.userId ? updated : m));
    });
    showNotice('Profile updated.');
  };

  const handleSaveAiOutput = async (entry: {
    mode: AiLabMode;
    title: string;
    promptSummary: string;
    resultSummary: string;
  }) => {
    if (firebaseUser) {
      const saved = await saveCloudAiOutput({ uid: firebaseUser.uid, ...entry });
      setAiHistory((prev) => [saved, ...prev]);
      return;
    }
    const localRecord: AiLabRecord = {
      outputId: makeSafeId('ai'),
      ownerId: profile.userId,
      mode: entry.mode,
      title: entry.title,
      promptSummary: entry.promptSummary,
      resultSummary: entry.resultSummary,
      createdAtMs: Date.now(),
    };
    setAiHistory((prev) => [localRecord, ...prev].slice(0, 25));
  };

  const handleDeleteAiOutput = async (outputId: string) => {
    if (firebaseUser && !outputId.startsWith('seed_')) {
      try {
        await deleteCloudAiOutput(outputId);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to delete item.', 'error');
        return;
      }
    }
    setAiHistory((prev) => prev.filter((item) => item.outputId !== outputId));
  };

  return (
    <div className="min-h-screen bg-white text-[#0B0B0B] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar — Deep Black (#0B0B0B, ~25% palette share) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B0B0B] text-white sticky top-0 h-screen justify-between border-r border-zinc-900">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-white/10">
            <button
              type="button"
              onClick={() => setActiveView('feed')}
              className="cursor-pointer focus-visible:outline-white"
              aria-label="Go to Rupal Feed"
            >
              <BrandMark inverted />
            </button>
          </div>

          <nav aria-label="Primary" className="px-3 py-5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#B3001B] text-white'
                      : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'connections' && stats.pendingIncoming > 0 && (
                    <span className="text-xs font-mono tabular-nums text-white/90">
                      {stats.pendingIncoming}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3">
            <Avatar
              name={profile.displayName}
              src={profile.avatarUrl}
              role={profile.role}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{profile.displayName}</p>
              <p className="text-xs text-zinc-400 truncate">
                {ROLE_LABELS[profile.role]}
                {firebaseUser ? ' · Synced' : ' · Guest'}
              </p>
            </div>
          </div>

          {firebaseUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 border border-white/15 rounded-md hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-white/10 border border-white/15 rounded-md hover:bg-[#B3001B] hover:border-[#B3001B] transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area — Premium White (#FFFFFF, ~65% palette share) */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (compact h-14 on mobile, h-16 on desktop) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur border-b border-zinc-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden">
              <BrandMark size="sm" />
            </span>
            <h1 className="hidden lg:block font-display font-bold text-xl tracking-tight text-[#0B0B0B] whitespace-nowrap">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative hidden sm:block w-56 md:w-72">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts, pitches, people..."
                aria-label="Search Rupal"
                className="w-full pl-9 pr-8 py-1.5 text-sm bg-zinc-50 border border-zinc-200 rounded-md text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:border-[#0B0B0B] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#0B0B0B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleOpenComposer(activeView === 'pitches' ? 'pitch' : 'build_log')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Post</span>
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 w-full max-w-[1180px] mx-auto px-4 sm:px-8 py-6 pb-24 lg:pb-12">
          {activeView === 'feed' && (
            <div className="grid xl:grid-cols-12 gap-10 items-start">
              {/* Primary Stream */}
              <div className="xl:col-span-8 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-200 mb-2">
                  <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg max-w-full">
                    {FEED_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setFeedCategory(tab.value)}
                        className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          feedCategory === tab.value
                            ? 'bg-[#0B0B0B] text-white'
                            : 'text-zinc-600 hover:text-[#0B0B0B]'
                        }`}
                      >
                        {tab.shortLabel ? (
                          <>
                            <span className="sm:hidden">{tab.shortLabel}</span>
                            <span className="hidden sm:inline">{tab.label}</span>
                          </>
                        ) : (
                          tab.label
                        )}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                    {filteredFeed.length} {filteredFeed.length === 1 ? 'post' : 'posts'}
                  </p>
                </div>

                {filteredFeed.length === 0 ? (
                  <div className="py-16 text-center border border-zinc-200 rounded-xl mt-6 space-y-3">
                    <p className="font-display font-bold text-[#0B0B0B]">Nothing matches this filter</p>
                    <p className="text-sm text-zinc-500">Reset filters or publish a new update to the feed.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedCategory('all');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 text-xs font-semibold bg-[#0B0B0B] text-white rounded-md hover:bg-[#B3001B] cursor-pointer"
                    >
                      Show All Posts
                    </button>
                  </div>
                ) : (
                  <div>
                    {filteredFeed.map((post) => {
                      const conn = getConnectionStateForMember(
                        connections,
                        profile.userId,
                        post.authorId,
                      );
                      return (
                        <PostCard
                          key={post.postId}
                          post={post}
                          isLiked={likedIds.includes(post.postId)}
                          isBookmarked={bookmarkedIds.includes(post.postId)}
                          comments={commentsByPost[post.postId] || []}
                          currentUserId={profile.userId}
                          currentUserRole={profile.role}
                          connectionStatus={conn.status}
                          onToggleLike={handleToggleLike}
                          onToggleBookmark={handleToggleBookmark}
                          onAddComment={handleAddComment}
                          onExpandComments={handleExpandComments}
                          onRoastPitch={(target) => setRoastTarget(target)}
                          onConnectAuthor={handleConnectFromPost}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Editorial Rail */}
              <aside className="hidden xl:block xl:col-span-4 space-y-6 sticky top-24">
                {featuredPitch && (
                  <section className="bg-[#0B0B0B] text-white rounded-xl p-6 space-y-4">
                    <p className="text-xs font-semibold text-[#FF6B7F]">Featured Pitch</p>
                    <h2 className="font-display font-bold text-lg leading-snug text-white">
                      {featuredPitch.title}
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-zinc-300 border-t border-white/10 pt-3">
                      {featuredPitch.stage && <span>{featuredPitch.stage}</span>}
                      {featuredPitch.fundingTarget && (
                        <>
                          <span aria-hidden="true" className="text-zinc-600">·</span>
                          <span className="font-mono text-white tabular-nums">
                            {featuredPitch.fundingTarget}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setRoastTarget(featuredPitch)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-md hover:bg-[#900016] transition-colors cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                        Roast Pitch
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('pitches')}
                        className="px-3 py-2 text-xs font-medium text-zinc-200 border border-white/20 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        All Pitches
                      </button>
                    </div>
                  </section>
                )}

                <section className="border-t border-zinc-200 pt-5">
                  <h3 className="font-display font-bold text-sm text-[#0B0B0B] mb-3">
                    Community Snapshot
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <p className="font-display font-extrabold text-xl text-[#0B0B0B] tabular-nums">
                        {stats.totalPitches}
                      </p>
                      <p className="text-xs text-zinc-500">Pitches</p>
                    </div>
                    <div>
                      <p className="font-display font-extrabold text-xl text-[#B3001B] tabular-nums">
                        {stats.totalInvestors}
                      </p>
                      <p className="text-xs text-zinc-500">Investors</p>
                    </div>
                    <div>
                      <p className="font-display font-extrabold text-xl text-[#0B0B0B] tabular-nums">
                        {stats.totalFounders + stats.totalBeginners}
                      </p>
                      <p className="text-xs text-zinc-500">Builders</p>
                    </div>
                  </div>
                </section>

                <section className="border-t border-zinc-200 pt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm text-[#0B0B0B]">AI Lab</h3>
                    <button
                      type="button"
                      onClick={() => setActiveView('ai-lab')}
                      className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    Spin a startup mashup, roast a pitch deck in one click, or translate confusing investor terms into plain English.
                  </p>
                </section>

                {suggestedMembers.length > 0 && (
                  <section className="border-t border-zinc-200 pt-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm text-[#0B0B0B]">Worth Meeting</h3>
                      <button
                        type="button"
                        onClick={() => setActiveView('people')}
                        className="text-xs font-medium text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
                      >
                        See all
                      </button>
                    </div>
                    <div className="space-y-3">
                      {suggestedMembers.map((member) => (
                        <div key={member.userId} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar
                              name={member.displayName}
                              src={member.avatarUrl}
                              role={member.role}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0B0B0B] truncate">
                                {member.displayName}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {ROLE_LABELS[member.role]} · {member.focus}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSendConnection(member, '')}
                            className="text-xs font-semibold text-[#B3001B] hover:underline shrink-0 cursor-pointer"
                          >
                            Connect
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </aside>
            </div>
          )}

          {activeView === 'pitches' && (
            <PitchesView
              posts={posts}
              likedIds={likedIds}
              bookmarkedIds={bookmarkedIds}
              commentsByPost={commentsByPost}
              currentUserId={profile.userId}
              currentUserRole={profile.role}
              searchQuery={searchQuery}
              onNewPitch={() => handleOpenComposer('pitch')}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onAddComment={handleAddComment}
              onExpandComments={handleExpandComments}
              onRoastPitch={(target) => setRoastTarget(target)}
            />
          )}

          {activeView === 'people' && (
            <PeopleView
              members={members}
              connections={connections}
              currentUserId={profile.userId}
              searchQuery={searchQuery}
              onSendConnection={handleSendConnection}
              onRespondConnection={handleRespondConnection}
            />
          )}

          {activeView === 'ai-lab' && (
            <AiLabView
              history={aiHistory}
              onSaveOutput={handleSaveAiOutput}
              onDeleteOutput={handleDeleteAiOutput}
              onShareToFeed={(prefill) => handleOpenComposer(prefill.category, prefill)}
            />
          )}

          {activeView === 'connections' && (
            <ConnectionsView
              profile={profile}
              connections={connections}
              bookmarkedPosts={bookmarkedPosts}
              isSignedIn={Boolean(firebaseUser)}
              onSaveProfile={handleSaveProfile}
              onRespondConnection={handleRespondConnection}
              onRemoveConnection={handleRemoveConnection}
              onOpenPitch={() => setActiveView('pitches')}
              onSignIn={handleSignIn}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="hidden lg:flex items-center justify-between px-8 py-5 border-t border-zinc-100 text-xs text-zinc-500">
          <span>Rupal Technologies Limited · Building Tomorrow. Today.</span>
          <span>Technology · Innovation · Growth · Partnership</span>
        </footer>
      </div>

      {/* Mobile Bottom Navigation (h-14 = 56px; header 56px + bottom 56px = 112px <= 15% of 844px) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#0B0B0B] text-white border-t border-white/10 grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                isActive ? 'text-[#FF6B7F]' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <ComposerModal
        open={composerOpen}
        defaultCategory={composerCategory}
        prefill={composerPrefill}
        currentUserRole={profile.role}
        onClose={() => setComposerOpen(false)}
        onPublish={handlePublishPost}
      />

      <RoastModal
        post={roastTarget}
        onClose={() => setRoastTarget(null)}
        onSaveOutput={handleSaveAiOutput}
      />

      {/* Quiet Toast Feedback */}
      {notice && (
        <div
          role="status"
          className={`fixed bottom-18 lg:bottom-6 right-4 z-50 px-4 py-2.5 rounded-lg text-xs font-medium border ${
            notice.tone === 'error'
              ? 'bg-[#FDF2F4] text-[#B3001B] border-[#B3001B]/30'
              : 'bg-[#0B0B0B] text-white border-zinc-800'
          }`}
        >
          {notice.text}
        </div>
      )}
    </div>
  );
}
