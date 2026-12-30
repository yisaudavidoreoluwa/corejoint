import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Flame,
  Home,
  LogIn,
  LogOut,
  Plus,
  Rocket,
  Search,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  isFirebaseConfigured,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail,
} from './lib/firebase';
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
  respondCloudConnection,
  saveBookmarksCloud,
  saveCloudAiOutput,
  subscribeCloudMembers,
  subscribeCloudPosts,
  subscribeOwnProfile,
  subscribePostComments,
  subscribePrivateAccount,
  subscribeUserAiOutputs,
  subscribeUserConnections,
  subscribeUserLikeForPost,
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
import { AuthPage } from './components/AuthPage';
import { OnboardingPage } from './components/OnboardingPage';
import { AnalyticsView } from './components/AnalyticsView';
import { ProfileView } from './components/ProfileView';
import { QuickComposerCard } from './components/QuickComposerCard';
import { CommunityPulseCard } from './components/CommunityPulseCard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { fetchAgentPosts, triggerAgentSync } from './services/aiClient';
import type {
  AiLabMode,
  AiLabRecord,
  AppView,
  ConnectionRecord,
  FeedPost,
  FundingStage,
  MemberProfile,
  OnboardingPreferences,
  PostCategory,
  PostComment,
  PostReactionState,
  UserRole,
} from './types/platform';

const GUEST_PROFILE: MemberProfile = {
  userId: 'guest_user',
  visibility: 'public',
  displayName: 'Guest Builder',
  handle: 'guest_core_joint',
  role: 'founder',
  headline: 'Exploring Core Joint',
  bio: 'Sign in with Google to publish and sync your network across devices.',
  focus: 'Startups & Software',
  seeking: 'Investors, co-builders, and mentors',
  offering: 'Fresh product feedback',
  location: 'Global',
  avatarUrl: '',
  createdAtMs: Date.now(),
  updatedAtMs: Date.now(),
};

const NAV_ITEMS: { id: AppView; label: string; shortLabel?: string; icon: typeof Home }[] = [
  { id: 'feed', label: 'Feed', icon: Home },
  { id: 'pitches', label: 'Pitches', icon: Rocket },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ai-lab', label: 'AI Lab', shortLabel: 'AI Lab', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'connections', label: 'Network', icon: UserCheck },
];

const FEED_TABS: { value: PostCategory | 'all' | 'web'; label: string; shortLabel?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pitch', label: 'Pitches' },
  { value: 'build_log', label: 'Builds', shortLabel: 'Builds' },
  { value: 'thesis', label: 'Wealth Joint', shortLabel: 'Wealth' },
  { value: 'question', label: 'Q&A' },
  { value: 'web', label: 'Ecosystem', shortLabel: 'Pulse' },
];

const VIEW_TITLES: Record<AppView, string> = {
  feed: 'Community',
  pitches: 'Pitches & Joints',
  people: 'People',
  'ai-lab': 'AI Lab',
  analytics: 'Analytics',
  connections: 'Network',
  profile: 'Profile',
};

const LOCAL_KEY = 'core_joint_guest_state_v1';
const WEB_REACTIONS_KEY = 'core_joint_web_reactions_v1';
const ONBOARDING_KEY = 'core_joint_onboarded_v1';
const POST_REACTIONS_KEY = 'core_joint_post_reactions_v1';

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

function getInitialQueryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

export default function App() {
  const initialViewParam = getInitialQueryParam('view');

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (initialViewParam === 'onboarding') return true;
    if (initialViewParam === 'auth') return false;
    try {
      return window.localStorage.getItem(ONBOARDING_KEY) !== 'done';
    } catch {
      return false;
    }
  });
  const [showAuthPage, setShowAuthPage] = useState<boolean>(() => initialViewParam === 'auth');
  const [onboardingInterests, setOnboardingInterests] = useState<string[]>([
    'Joint Ventures',
    'SaaS & DevTools',
  ]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (
      initialViewParam === 'pitches' ||
      initialViewParam === 'people' ||
      initialViewParam === 'ai-lab' ||
      initialViewParam === 'analytics' ||
      initialViewParam === 'connections' ||
      initialViewParam === 'profile'
    ) {
      return initialViewParam;
    }
    return 'feed';
  });
  const [previousView, setPreviousView] = useState<AppView>('feed');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  const [feedCategory, setFeedCategory] = useState<PostCategory | 'all' | 'web'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [profile, setProfile] = useState<MemberProfile>(GUEST_PROFILE);
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [webPosts, setWebPosts] = useState<FeedPost[]>([]);
  const [webLikedIds, setWebLikedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(WEB_REACTIONS_KEY);
      const parsed = raw ? (JSON.parse(raw) as { likedIds?: string[] }) : {};
      return Array.isArray(parsed.likedIds) ? parsed.likedIds : [];
    } catch {
      return [];
    }
  });
  const [reactions, setReactions] = useState<PostReactionState>(() => {
    try {
      const raw = window.localStorage.getItem(POST_REACTIONS_KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<PostReactionState>) : {};
      return {
        backedIds: Array.isArray(parsed.backedIds) ? parsed.backedIds : [],
        collabIds: Array.isArray(parsed.collabIds) ? parsed.collabIds : [],
      };
    } catch {
      return { backedIds: [], collabIds: [] };
    }
  });
  const [members, setMembers] = useState<MemberProfile[]>(SEED_MEMBERS);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>(SEED_COMMENTS);
  const [expandedCloudPostIds, setExpandedCloudPostIds] = useState<string[]>([]);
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
  const preferredRoleRef = useRef<UserRole>('founder');

  const showNotice = (text: string, tone: 'default' | 'error' = 'default') => {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Persist local Back/Collab and ecosystem reactions across reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(WEB_REACTIONS_KEY, JSON.stringify({ likedIds: webLikedIds }));
      window.localStorage.setItem(POST_REACTIONS_KEY, JSON.stringify(reactions));
    } catch {
      // ignore quota issues
    }
  }, [webLikedIds, reactions]);

  // Silent automatic 5-second background sync across open platforms (HN, Dev.to, Lobste.rs, GitHub)
  useEffect(() => {
    let active = true;
    let inFlight = false;

    const applyIfChanged = (incoming: FeedPost[]) => {
      if (!active || incoming.length === 0) return;
      setWebPosts((prev) => {
        if (prev.length === incoming.length && prev[0]?.postId === incoming[0]?.postId) {
          const prevIds = prev.map((p) => p.postId).join(',');
          const nextIds = incoming.map((p) => p.postId).join(',');
          if (prevIds === nextIds) return prev;
        }
        return incoming;
      });
    };

    const silentSync = async () => {
      if (!active || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const res = await fetchAgentPosts();
        if (!active) return;
        applyIfChanged(res.posts);
        const staleMs = 5 * 1000;
        const isStale = !res.status.lastRunAtMs || Date.now() - res.status.lastRunAtMs >= staleMs;
        if ((res.posts.length === 0 || isStale) && !res.status.running) {
          const synced = await triggerAgentSync();
          if (!active) return;
          applyIfChanged(synced.posts);
        }
      } catch {
        // Keep community feed uninterrupted if background sync is temporarily unreachable
      } finally {
        inFlight = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        silentSync();
      }
    };

    silentSync();
    const timer = window.setInterval(silentSync, 5 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Load saved guest state on mount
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

  // Persist guest preview state locally when signed out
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

  // Firebase Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfileReadyUid(null);
        setExpandedCloudPostIds([]);
        setAuthReady(true);
        return;
      }

      try {
        const { profile: userProf, bookmarkedPostIds, isNewUser } =
          await ensureUserProfileAndAccount({
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || 'Core Joint Builder',
            photoURL: user.photoURL || '',
            preferredRole: preferredRoleRef.current,
          });
        setProfile(userProf);
        setBookmarkedIds(bookmarkedPostIds);
        setProfileReadyUid(user.uid);
        setShowAuthPage(false);
        if (isNewUser) {
          showNotice(`Welcome to Core Joint, ${userProf.displayName}. Real-time sync is active.`);
        }
      } catch (err) {
        setProfileReadyUid(null);
        showNotice(
          err instanceof Error ? 'Signed in with partial profile sync.' : 'Cloud sync issue.',
          'error',
        );
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Real-time Firestore subscriptions (gated on profile initialization)
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || profileReadyUid !== firebaseUser.uid) return;
    const uid = firebaseUser.uid;
    const handleStreamError = (label: string) => () => {
      showNotice(`Live ${label} sync interrupted.`, 'error');
    };

    const unsubPosts = subscribeCloudPosts((cloudPosts) => {
      const cloudPostIds = new Set(cloudPosts.map((p) => p.postId));
      setPosts([...cloudPosts, ...SEED_POSTS.filter((p) => !cloudPostIds.has(p.postId))]);
    }, handleStreamError('posts'));

    const unsubMembers = subscribeCloudMembers((cloudMembers) => {
      const cloudMemberIds = new Set(cloudMembers.map((m) => m.userId));
      setMembers([...cloudMembers, ...SEED_MEMBERS.filter((m) => !cloudMemberIds.has(m.userId))]);
    }, handleStreamError('members'));

    const unsubOwnProfile = subscribeOwnProfile(
      uid,
      (cloudProfile) => {
        if (cloudProfile) setProfile(cloudProfile);
      },
      handleStreamError('profile'),
    );

    const unsubPrivate = subscribePrivateAccount(
      uid,
      (bookmarks) => {
        setBookmarkedIds(bookmarks);
      },
      handleStreamError('bookmarks'),
    );

    const unsubConnections = subscribeUserConnections(
      uid,
      (cloudConns) => {
        setConnections(cloudConns);
      },
      handleStreamError('connections'),
    );

    const unsubAi = subscribeUserAiOutputs(
      uid,
      (cloudAi) => {
        setAiHistory(cloudAi);
      },
      handleStreamError('AI history'),
    );

    return () => {
      unsubPosts();
      unsubMembers();
      unsubOwnProfile();
      unsubPrivate();
      unsubConnections();
      unsubAi();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid]);

  // Real-time comment listeners for expanded cloud posts
  const expandedKey = expandedCloudPostIds.slice().sort().join(',');
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || profileReadyUid !== firebaseUser.uid || !expandedKey) return;
    const ids = expandedKey.split(',').filter(Boolean);
    const unsubs = ids.map((postId) =>
      subscribePostComments(postId, (liveComments) => {
        setCommentsByPost((prev) => ({ ...prev, [postId]: liveComments }));
      }),
    );
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid, expandedKey]);

  // Real-time single-doc like status listeners for visible cloud posts
  const cloudPostIdsKey = useMemo(
    () =>
      posts
        .filter((p) => p.source === 'cloud')
        .map((p) => p.postId)
        .sort()
        .join(','),
    [posts],
  );
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || profileReadyUid !== firebaseUser.uid || !cloudPostIdsKey) return;
    const uid = firebaseUser.uid;
    const ids = cloudPostIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((postId) =>
      subscribeUserLikeForPost(postId, uid, (liked) => {
        setLikedIds((prev) => {
          const exists = prev.includes(postId);
          if (liked && !exists) return [...prev, postId];
          if (!liked && exists) return prev.filter((id) => id !== postId);
          return prev;
        });
      }),
    );
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid, cloudPostIdsKey]);

  const allPosts = useMemo<FeedPost[]>(() => {
    const merged = new Map<string, FeedPost>();
    for (const p of posts) {
      merged.set(p.postId, p);
    }
    for (const wp of webPosts) {
      if (!merged.has(wp.postId)) {
        const localLiked = webLikedIds.includes(wp.postId) ? 1 : 0;
        const localCommentCount = commentsByPost[wp.postId]?.length ?? 0;
        merged.set(wp.postId, {
          ...wp,
          source: 'web',
          likesCount: Math.max(wp.likesCount || 0, 0) + localLiked,
          commentsCount: Math.max(wp.commentsCount || 0, localCommentCount),
        });
      }
    }
    // Keep Core Joint member & community posts prioritized ahead of passive web signals
    return Array.from(merged.values()).sort((a, b) => {
      const aIsWeb = a.source === 'web' ? 1 : 0;
      const bIsWeb = b.source === 'web' ? 1 : 0;
      if (aIsWeb !== bIsWeb) return aIsWeb - bIsWeb;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [posts, webPosts, webLikedIds, commentsByPost]);

  const effectiveLikedIds = useMemo(
    () => Array.from(new Set([...likedIds, ...webLikedIds])),
    [likedIds, webLikedIds],
  );

  const stats = useMemo(
    () => computeCommunityStats(allPosts, members, connections, profile.userId),
    [allPosts, members, connections, profile.userId],
  );

  const filteredFeed = useMemo(() => {
    const list = filterPosts(allPosts, feedCategory, searchQuery);
    // In the main "All" view (without search), show community posts first + a light touch of ecosystem threads
    if (feedCategory === 'all' && !searchQuery.trim()) {
      const community = list.filter((p) => p.source !== 'web');
      const ecosystem = list.filter((p) => p.source === 'web').slice(0, 4);
      return [...community, ...ecosystem];
    }
    return list;
  }, [allPosts, feedCategory, searchQuery]);

  const featuredPitch = useMemo(() => {
    const pitches = allPosts.filter((p) => p.category === 'pitch');
    const topFeedId = filteredFeed[0]?.postId;
    return pitches.find((p) => p.postId !== topFeedId) || pitches[0] || null;
  }, [allPosts, filteredFeed]);

  const suggestedMembers = useMemo(
    () =>
      members
        .filter((m) => m.userId !== profile.userId)
        .filter((m) => getConnectionStateForMember(connections, profile.userId, m.userId).status === 'none')
        .slice(0, 3),
    [members, connections, profile.userId],
  );

  const bookmarkedPosts = useMemo(
    () => allPosts.filter((p) => bookmarkedIds.includes(p.postId)),
    [allPosts, bookmarkedIds],
  );

  const viewedProfileMember = useMemo<MemberProfile>(() => {
    if (!selectedProfileId || selectedProfileId === profile.userId) return profile;
    const found = members.find((m) => m.userId === selectedProfileId);
    if (found) return found;
    // Synthesize safe display stub from author post data if profile not yet synced
    const authorPost = allPosts.find((p) => p.authorId === selectedProfileId);
    if (authorPost) {
      return {
        userId: authorPost.authorId,
        visibility: 'public',
        displayName: authorPost.authorName,
        handle: authorPost.authorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'member',
        role: authorPost.authorRole,
        headline: authorPost.authorHeadline,
        bio: '',
        focus: authorPost.tags[0] || 'Technology',
        seeking: '',
        offering: '',
        location: '',
        avatarUrl: authorPost.authorAvatarUrl,
        createdAtMs: authorPost.createdAtMs,
        updatedAtMs: authorPost.updatedAtMs,
      };
    }
    return profile;
  }, [selectedProfileId, profile, members, allPosts]);

  const handleOpenProfile = (userId: string) => {
    if (activeView !== 'profile') {
      setPreviousView(activeView);
    }
    setSelectedProfileId(userId);
    setActiveView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const markOnboardingDone = (prefs?: OnboardingPreferences) => {
    try {
      window.localStorage.setItem(ONBOARDING_KEY, 'done');
    } catch {
      // ignore storage errors
    }
    if (prefs) {
      preferredRoleRef.current = prefs.role;
      setOnboardingInterests(prefs.interests);
      setProfile((prev) => ({
        ...prev,
        role: prefs.role,
        focus: prefs.interests.slice(0, 2).join(' · ') || prev.focus,
      }));
    }
    setShowOnboarding(false);
  };

  const handleOpenAuthPage = () => {
    setShowOnboarding(false);
    setShowAuthPage(true);
  };

  const handleGoogleSignIn = async (preferredRole: UserRole = 'founder') => {
    preferredRoleRef.current = preferredRole;
    await signInWithGoogle();
    markOnboardingDone();
    setShowAuthPage(false);
    showNotice('Signed in with Google. Live sync active.');
  };

  const handleEmailSignIn = async (email: string, password: string, preferredRole: UserRole) => {
    preferredRoleRef.current = preferredRole;
    await signInWithEmail(email, password);
    markOnboardingDone();
    setShowAuthPage(false);
    showNotice('Signed in. Live sync active.');
  };

  const handleEmailSignUp = async (
    name: string,
    email: string,
    password: string,
    preferredRole: UserRole,
  ) => {
    preferredRoleRef.current = preferredRole;
    await signUpWithEmail(email, password, name);
    markOnboardingDone();
    setShowAuthPage(false);
    showNotice(`Welcome to Core Joint, ${name.trim()}!`);
  };

  const handleSignOut = async () => {
    await signOutUser();
    setProfileReadyUid(null);
    setExpandedCloudPostIds([]);
    setProfile(GUEST_PROFILE);
    setPosts(SEED_POSTS);
    setMembers(SEED_MEMBERS);
    setCommentsByPost(SEED_COMMENTS);
    setConnections(SEED_CONNECTIONS);
    setAiHistory(SEED_AI_HISTORY);
    setLikedIds([]);
    setBookmarkedIds([]);
    setSelectedProfileId(null);
    setActiveView('feed');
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
      setPosts((prev) =>
        prev.some((p) => p.postId === created.postId) ? prev : [created, ...prev],
      );
      showNotice('Published live to Core Joint.');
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
    if (post.source === 'web') {
      setWebLikedIds((prev) =>
        prev.includes(post.postId)
          ? prev.filter((id) => id !== post.postId)
          : [...prev, post.postId],
      );
      return;
    }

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

  const handleToggleBack = (post: FeedPost) => {
    setReactions((prev) => {
      const exists = prev.backedIds.includes(post.postId);
      const nextIds = exists
        ? prev.backedIds.filter((id) => id !== post.postId)
        : [...prev.backedIds, post.postId];
      showNotice(exists ? 'Backing removed.' : `Backed "${post.title.slice(0, 36)}".`);
      return { ...prev, backedIds: nextIds };
    });
  };

  const handleToggleCollab = (post: FeedPost) => {
    setReactions((prev) => {
      const exists = prev.collabIds.includes(post.postId);
      const nextIds = exists
        ? prev.collabIds.filter((id) => id !== post.postId)
        : [...prev.collabIds, post.postId];
      showNotice(
        exists
          ? 'Removed collaboration hand-raise.'
          : `Collab request noted for ${post.authorName}!`,
      );
      return { ...prev, collabIds: nextIds };
    });
  };

  const handleQuickPost = async (text: string, category: PostCategory) => {
    const clean = text.trim();
    const firstSentence = clean.split(/[.!?]/)[0]?.trim() || clean;
    const title = firstSentence.slice(0, 88) || 'Quick builder update';
    await handlePublishPost({
      category,
      title: title.length >= 3 ? title : 'Community update',
      body: clean,
      codeSnippet: '',
      tags: onboardingInterests.slice(0, 2),
      stage: '',
      fundingTarget: '',
      traction: '',
      imageUrl: '',
    });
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

  const handleExpandComments = (postId: string) => {
    const post = allPosts.find((p) => p.postId === postId);
    if (firebaseUser && post?.source === 'cloud') {
      setExpandedCloudPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
    }
  };

  const handleCollapseComments = (postId: string) => {
    setExpandedCloudPostIds((prev) => prev.filter((id) => id !== postId));
  };

  const handleAddComment = async (postId: string, body: string) => {
    const post = allPosts.find((p) => p.postId === postId);
    if (firebaseUser && post?.source === 'cloud') {
      setExpandedCloudPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
      const created = await createCloudComment(postId, profile, body);
      setCommentsByPost((prev) => {
        const list = prev[postId] || [];
        if (list.some((c) => c.commentId === created.commentId)) return prev;
        return { ...prev, [postId]: [...list, created] };
      });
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
    if (post?.source !== 'web') {
      setPosts((prev) =>
        prev.map((p) => (p.postId === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
      );
    }
  };

  const handleSendConnection = async (target: MemberProfile, note: string) => {
    const existing = getConnectionStateForMember(connections, profile.userId, target.userId);
    if (existing.status !== 'none') return;

    const isSeedTarget = target.userId.startsWith('seed_');
    if (firebaseUser && !isSeedTarget) {
      try {
        const created = await createCloudConnection(profile, target, note);
        setConnections((prev) =>
          prev.some((c) => c.connectionId === created.connectionId) ? prev : [created, ...prev],
        );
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
      await handleSendConnection(member, `Loved your post "${post.title.slice(0, 60)}" on Core Joint.`);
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
      setAiHistory((prev) =>
        prev.some((a) => a.outputId === saved.outputId) ? prev : [saved, ...prev],
      );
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

  // Onboarding Page (shown on first visit or via ?view=onboarding / Profile)
  if (showOnboarding) {
    return (
      <OnboardingPage
        initialRole={profile.role}
        initialInterests={onboardingInterests}
        onFinishToFeed={(prefs) => {
          markOnboardingDone(prefs);
          showNotice('Welcome to Core Joint! Start connecting or drop a quick post.');
        }}
        onFinishToAuth={(prefs) => {
          markOnboardingDone(prefs);
          setShowAuthPage(true);
        }}
        onSkip={() => {
          markOnboardingDone();
        }}
      />
    );
  }

  // Dedicated Authentication Page (Google + Email & Password)
  if (showAuthPage) {
    return (
      <AuthPage
        isConfigured={isFirebaseConfigured}
        initialRole={profile.role}
        showBack
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onContinueGuest={() => setShowAuthPage(false)}
        onOpenOnboarding={() => {
          setShowAuthPage(false);
          setShowOnboarding(true);
        }}
      />
    );
  }

  // Main Elevated Borderless Web & Mobile App Shell
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#0B0B0B] flex flex-col lg:flex-row">
      {/* Desktop Floating Obsidian Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0B0B0B] text-white sticky top-4 h-[calc(100vh-2rem)] my-4 ml-4 rounded-3xl shadow-rupal-dark justify-between p-4">
        <div>
          <div className="h-14 px-2 flex items-center">
            <button
              type="button"
              onClick={() => setActiveView('feed')}
              className="cursor-pointer focus-visible:outline-white text-left"
              aria-label="Go to Core Joint Feed"
            >
              <BrandMark inverted showSubline />
            </button>
          </div>

          <nav aria-label="Primary" className="py-5 space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-4 py-2.5 rounded-2xl text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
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

        <div className="space-y-2.5 pt-3">
          <button
            type="button"
            onClick={() => handleOpenProfile(profile.userId)}
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/8 hover:bg-white/12 transition-colors text-left cursor-pointer"
          >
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
          </button>

          <PWAInstallButton variant="sidebar" />

          {firebaseUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-zinc-300 bg-white/8 rounded-xl hover:bg-white/15 hover:text-white transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenAuthPage}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-white/12 rounded-xl hover:bg-[#B3001B] transition-all cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign In / Up</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Elevated Top Header — edge-to-edge on mobile */}
        <header className="sticky top-0 lg:top-4 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur lg:mx-8 px-3 sm:px-6 lg:rounded-2xl shadow-rupal-sm flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView('feed')}
              className="lg:hidden cursor-pointer"
              aria-label="Go to Core Joint Feed"
            >
              <BrandMark size="sm" />
            </button>
            <h1 className="hidden lg:block font-display font-bold text-lg tracking-tight text-[#0B0B0B] whitespace-nowrap">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="relative hidden sm:block w-56 md:w-72">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posts, pitches, people..."
                aria-label="Search Core Joint"
                className="w-full pl-10 pr-8 py-2 text-sm bg-[#F5F5F7] rounded-xl text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:shadow-rupal-xs outline-none transition-all"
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
              onClick={() => handleOpenProfile(profile.userId)}
              aria-label="Open my profile"
              className="lg:hidden rounded-full shrink-0 cursor-pointer"
            >
              <Avatar
                name={profile.displayName}
                src={profile.avatarUrl}
                role={profile.role}
                size="sm"
              />
            </button>

            <div className="lg:hidden">
              <PWAInstallButton variant="header" />
            </div>

            {!firebaseUser && (
              <button
                type="button"
                onClick={handleOpenAuthPage}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#F5F5F7] text-[#0B0B0B] rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenComposer(activeView === 'pitches' ? 'pitch' : 'build_log')}
              aria-label="Create new post"
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Post</span>
              <span className="sm:hidden">Post</span>
            </button>
          </div>
        </header>

        {/* Main Workspace — balanced 12px side margin on mobile */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 lg:mt-3 pb-20 lg:pb-12">
          {activeView === 'feed' && (
            <div className="grid xl:grid-cols-12 gap-3 sm:gap-7 items-start">
              {/* Primary Community Stream */}
              <div className="xl:col-span-8 min-w-0 space-y-3 sm:space-y-5">
                {/* Inline Quick Composer for instant builder, founder & investor participation */}
                <QuickComposerCard
                  profile={profile}
                  onQuickPost={handleQuickPost}
                  onOpenFullComposer={(cat) => handleOpenComposer(cat)}
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center justify-between sm:justify-start gap-0.5 sm:gap-1 p-1 sm:p-1.5 bg-white rounded-2xl shadow-rupal-sm overflow-x-auto no-scrollbar w-full sm:w-auto sm:max-w-full">
                    {FEED_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setFeedCategory(tab.value)}
                        className={`px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          feedCategory === tab.value
                            ? 'bg-[#0B0B0B] text-white shadow-rupal-sm'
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
                  <p className="hidden sm:block text-xs font-medium text-zinc-500 tabular-nums whitespace-nowrap">
                    {filteredFeed.length} {filteredFeed.length === 1 ? 'post' : 'posts'}
                  </p>
                </div>

                {/* Mobile Weekly Check-in Poll right inside the interactive stream */}
                <div className="xl:hidden">
                  <CommunityPulseCard
                    onPromptPost={(body) =>
                      handleOpenComposer('build_log', {
                        title: 'My weekly builder focus',
                        body,
                        category: 'build_log',
                        tags: 'Weekly Goal, Collab',
                      })
                    }
                  />
                </div>

                {filteredFeed.length === 0 ? (
                  <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm py-14 px-4 sm:px-6 text-center space-y-3">
                    <p className="font-display font-bold text-[#0B0B0B]">
                      {feedCategory === 'web'
                        ? 'Ecosystem pulse is updating silently'
                        : 'Nothing matches this filter'}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {feedCategory === 'web'
                        ? 'Founder launches, investor threads, and builder signals appear here automatically in the background.'
                        : 'Reset filters or share the first update with Core Joint.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFeedCategory('all');
                        setSearchQuery('');
                      }}
                      className="px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] cursor-pointer"
                    >
                      Show All Discussions
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 sm:space-y-5">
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
                          isLiked={effectiveLikedIds.includes(post.postId)}
                          isBacked={reactions.backedIds.includes(post.postId)}
                          isCollabing={reactions.collabIds.includes(post.postId)}
                          isBookmarked={bookmarkedIds.includes(post.postId)}
                          comments={commentsByPost[post.postId] || []}
                          currentUserId={profile.userId}
                          currentUserRole={profile.role}
                          connectionStatus={conn.status}
                          onToggleLike={handleToggleLike}
                          onToggleBack={handleToggleBack}
                          onToggleCollab={handleToggleCollab}
                          onToggleBookmark={handleToggleBookmark}
                          onAddComment={handleAddComment}
                          onExpandComments={handleExpandComments}
                          onCollapseComments={handleCollapseComments}
                          onRoastPitch={(target) => setRoastTarget(target)}
                          onConnectAuthor={handleConnectFromPost}
                          onOpenProfile={post.source === 'web' ? undefined : handleOpenProfile}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Elevated Community Rail */}
              <aside className="hidden xl:block xl:col-span-4 space-y-5 sticky top-24">
                <CommunityPulseCard
                  onPromptPost={(body) =>
                    handleOpenComposer('build_log', {
                      title: 'My weekly builder focus',
                      body,
                      category: 'build_log',
                      tags: 'Weekly Goal, Collab',
                    })
                  }
                />
                {featuredPitch && (
                  <section className="bg-[#0B0B0B] text-white rounded-3xl shadow-rupal-dark p-6 space-y-4">
                    <p className="text-xs font-semibold text-[#FF6B7F]">Featured Pitch</p>
                    <h2 className="font-display font-bold text-lg leading-snug text-white">
                      {featuredPitch.title}
                    </h2>
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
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
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                        Roast Pitch
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('pitches')}
                        className="px-4 py-2.5 text-xs font-semibold text-zinc-200 bg-white/10 rounded-xl hover:bg-white/20 transition-all cursor-pointer"
                      >
                        All Pitches
                      </button>
                    </div>
                  </section>
                )}

                <section className="bg-white rounded-3xl shadow-rupal-sm p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm text-[#0B0B0B]">
                      Community Snapshot
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveView('analytics')}
                      className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                    >
                      Stats
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-2xl bg-[#F5F5F7] text-center">
                      <p className="font-display font-extrabold text-xl text-[#0B0B0B] tabular-nums">
                        {stats.totalPitches}
                      </p>
                      <p className="text-[11px] text-zinc-500">Pitches</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F5F5F7] text-center">
                      <p className="font-display font-extrabold text-xl text-[#B3001B] tabular-nums">
                        {stats.totalInvestors}
                      </p>
                      <p className="text-[11px] text-zinc-500">Investors</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#F5F5F7] text-center">
                      <p className="font-display font-extrabold text-xl text-[#0B0B0B] tabular-nums">
                        {stats.totalFounders + stats.totalBeginners}
                      </p>
                      <p className="text-[11px] text-zinc-500">Builders</p>
                    </div>
                  </div>
                </section>

                <section className="bg-white rounded-3xl shadow-rupal-sm p-6 space-y-3">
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
                  <section className="bg-white rounded-3xl shadow-rupal-sm p-6 space-y-4">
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
                          <button
                            type="button"
                            onClick={() => handleOpenProfile(member.userId)}
                            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                          >
                            <Avatar
                              name={member.displayName}
                              src={member.avatarUrl}
                              role={member.role}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0B0B0B] truncate group-hover:text-[#B3001B] transition-colors">
                                {member.displayName}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {ROLE_LABELS[member.role]} · {member.focus}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendConnection(member, '')}
                            className="px-2.5 py-1 rounded-lg bg-[#FDF2F4] text-xs font-semibold text-[#B3001B] hover:bg-[#B3001B] hover:text-white transition-all shrink-0 cursor-pointer"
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
              posts={allPosts}
              likedIds={effectiveLikedIds}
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
              onCollapseComments={handleCollapseComments}
              onRoastPitch={(target) => setRoastTarget(target)}
              onOpenProfile={handleOpenProfile}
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
              onOpenProfile={handleOpenProfile}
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

          {activeView === 'analytics' && (
            <AnalyticsView
              posts={allPosts}
              members={members}
              connections={connections}
              aiHistory={aiHistory}
              commentsByPost={commentsByPost}
              currentUserId={profile.userId}
              isSignedIn={Boolean(firebaseUser)}
              onRoastPitch={(target) => setRoastTarget(target)}
              onOpenAuth={handleOpenAuthPage}
              onOpenFeed={() => setActiveView('feed')}
              onOpenProfile={handleOpenProfile}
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
              onSignIn={handleOpenAuthPage}
              onOpenProfile={handleOpenProfile}
            />
          )}

          {activeView === 'profile' && (
            <ProfileView
              member={viewedProfileMember}
              currentUser={profile}
              allPosts={allPosts}
              connections={connections}
              likedIds={effectiveLikedIds}
              bookmarkedIds={bookmarkedIds}
              commentsByPost={commentsByPost}
              isSignedIn={Boolean(firebaseUser)}
              onBack={() => setActiveView(previousView === 'profile' ? 'feed' : previousView)}
              onSaveProfile={handleSaveProfile}
              onSendConnection={handleSendConnection}
              onRespondConnection={handleRespondConnection}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onAddComment={handleAddComment}
              onExpandComments={handleExpandComments}
              onCollapseComments={handleCollapseComments}
              onRoastPitch={(target) => setRoastTarget(target)}
              onOpenAuth={handleOpenAuthPage}
              onOpenOnboarding={() => setShowOnboarding(true)}
            />
          )}
        </main>

        {/* Quiet Borderless Footer */}
        <footer className="hidden lg:flex items-center justify-between px-8 py-6 text-xs text-zinc-500">
          <span>Core Joint · Built and developed by Rupal Technologies Limited</span>
          <span>Investors · Startup Founders · Tech Beginners</span>
        </footer>
      </div>

      {/* Mobile Bottom Navigation (borderless elevated obsidian bar with safe-area support) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[calc(3.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-[#0B0B0B] text-white shadow-rupal-dark grid grid-cols-6"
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
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer px-0.5 ${
                isActive ? 'text-[#FF6B7F]' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.shortLabel || item.label}</span>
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

      {/* Elevated Toast Feedback */}
      {notice && (
        <div
          role="status"
          className={`fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-6 inset-x-3 sm:inset-x-auto sm:right-4 z-50 px-4 py-3 rounded-2xl text-xs font-semibold text-center sm:text-left ${
            notice.tone === 'error'
              ? 'bg-[#FDF2F4] text-[#B3001B] shadow-rupal-md'
              : 'bg-[#0B0B0B] text-white shadow-rupal-dark'
          }`}
        >
          {notice.text}
        </div>
      )}
      {/* Offline Connectivity Banner */}
      <OfflineIndicator />
    </div>
  );
}
