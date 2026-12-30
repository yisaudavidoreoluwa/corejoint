import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowUp,
  BarChart3,
  Flame,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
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
  ensureCloudConversation,
  ensureUserProfileAndAccount,
  fetchPostMediaByIds,
  markCloudConversationRead,
  respondCloudConnection,
  saveBookmarksCloud,
  saveCloudAiOutput,
  sendCloudChatMessage,
  subscribeCloudMembers,
  subscribeCloudPosts,
  subscribeConversationMessages,
  subscribeOwnProfile,
  subscribePostComments,
  subscribePrivateAccount,
  subscribeUserAiOutputs,
  subscribeUserConnections,
  subscribeUserConversations,
  subscribeUserLikeForPost,
  toggleCloudLike,
  updateCloudProfile,
} from './services/firestoreService';
import {
  computeCommunityStats,
  filterPosts,
  filterPostsByRole,
  getConnectionStateForMember,
  getUnreadMessagesCount,
  makeConnectionId,
  makeConversationId,
  makeSafeId,
  rankFeedAlgorithmically,
  ROLE_LABELS,
} from './utils/platformLogic';
import { BrandMark } from './components/BrandMark';
import { Avatar } from './components/Avatar';
import { PostCard } from './components/PostCard';
import { ComposerModal, type PublishPostPayload } from './components/ComposerModal';
import { AiLabView } from './components/AiLabView';
import { PeopleView } from './components/PeopleView';
import { PitchesView } from './components/PitchesView';
import { ConnectionsView } from './components/ConnectionsView';
import { MessagesView } from './components/MessagesView';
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
  ChatConversation,
  ChatMessage,
  ConnectionRecord,
  FeedPost,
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

const SIDEBAR_NAV_ITEMS: { id: AppView; label: string; shortLabel?: string; icon: typeof Home }[] = [
  { id: 'feed', label: 'Feed', icon: Home },
  { id: 'pitches', label: 'Pitches', icon: Rocket },
  { id: 'messages', label: 'Messages', shortLabel: 'Chat', icon: MessageCircle },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ai-lab', label: 'AI Lab', shortLabel: 'AI Lab', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'connections', label: 'Network', icon: UserCheck },
];

const MOBILE_NAV_ITEMS: { id: AppView; label: string; shortLabel?: string; icon: typeof Home }[] = [
  { id: 'feed', label: 'Feed', icon: Home },
  { id: 'pitches', label: 'Pitches', icon: Rocket },
  { id: 'messages', label: 'Chat', shortLabel: 'Chat', icon: MessageCircle },
  { id: 'people', label: 'People', icon: Users },
  { id: 'ai-lab', label: 'AI Lab', shortLabel: 'AI Lab', icon: Sparkles },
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

const ROLE_FILTER_CHIPS: { value: UserRole | 'entrepreneur' | 'all'; label: string }[] = [
  { value: 'all', label: 'All Voices' },
  { value: 'founder', label: 'Founders' },
  { value: 'investor', label: 'Investors' },
  { value: 'entrepreneur', label: 'Entrepreneurs' },
  { value: 'beginner', label: 'Beginners' },
];

const VIEW_TITLES: Record<AppView, string> = {
  feed: 'Community',
  pitches: 'Pitches & Joints',
  messages: 'Messages',
  people: 'People',
  'ai-lab': 'AI Lab',
  analytics: 'Analytics',
  connections: 'Network',
  profile: 'Profile',
};

const LOCAL_KEY = 'core_joint_guest_state_v1';
const WEB_REACTIONS_KEY = 'core_joint_web_reactions_v1';
const ONBOARDING_KEY = 'core_joint_onboarded_v1';
const PREFS_KEY = 'core_joint_prefs_v1';
const POST_REACTIONS_KEY = 'core_joint_post_reactions_v1';
const FEED_CURSOR_PREFIX = 'core_joint_feed_cursor_v1_';
const GUEST_CHAT_KEY = 'core_joint_guest_chat_v1';
const INITIAL_VISIBLE_POSTS = 10;
const LOAD_MORE_STEP = 8;

function readSavedCursor(userId: string): number {
  try {
    const raw = window.localStorage.getItem(`${FEED_CURSOR_PREFIX}${userId}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeSavedCursor(userId: string, ms: number) {
  if (!userId || ms <= 0) return;
  try {
    const prev = readSavedCursor(userId);
    if (ms > prev) {
      window.localStorage.setItem(`${FEED_CURSOR_PREFIX}${userId}`, String(ms));
    }
  } catch {
    // ignore storage quota errors
  }
}

function readGuestChat(): {
  conversations: ChatConversation[];
  messagesByConv: Record<string, ChatMessage[]>;
} {
  try {
    const raw = window.localStorage.getItem(GUEST_CHAT_KEY);
    if (!raw) return { conversations: [], messagesByConv: {} };
    const parsed = JSON.parse(raw) as {
      conversations?: ChatConversation[];
      messagesByConv?: Record<string, ChatMessage[]>;
    };
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messagesByConv: parsed.messagesByConv && typeof parsed.messagesByConv === 'object' ? parsed.messagesByConv : {},
    };
  } catch {
    return { conversations: [], messagesByConv: {} };
  }
}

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
  const [onboardingInterests, setOnboardingInterests] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OnboardingPreferences>;
        if (Array.isArray(parsed.interests) && parsed.interests.length > 0) return parsed.interests;
      }
    } catch {
      // ignore
    }
    return ['Joint Ventures', 'SaaS & DevTools'];
  });
  const [onboardingPersona, setOnboardingPersona] = useState<string>(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<OnboardingPreferences>;
        if (typeof parsed.personaLabel === 'string') return parsed.personaLabel;
      }
    } catch {
      // ignore
    }
    return '';
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>(() => {
    if (
      initialViewParam === 'pitches' ||
      initialViewParam === 'messages' ||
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
  const [feedRoleFilter, setFeedRoleFilter] = useState<UserRole | 'entrepreneur' | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_POSTS);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);
  const [feedBaselineMs, setFeedBaselineMs] = useState<number>(() => readSavedCursor(GUEST_PROFILE.userId));
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const lastEndSyncMsRef = useRef<number>(0);

  const [profile, setProfile] = useState<MemberProfile>(GUEST_PROFILE);
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [postMediaMap, setPostMediaMap] = useState<Record<string, string>>({});
  const fetchedMediaIdsRef = useRef<Set<string>>(new Set());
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

  // Direct messaging state (Firestore cloud + localStorage fallback for guest & seed threads)
  const [cloudConversations, setCloudConversations] = useState<ChatConversation[]>([]);
  const [localConversations, setLocalConversations] = useState<ChatConversation[]>(
    () => readGuestChat().conversations,
  );
  const [chatMessagesByConv, setChatMessagesByConv] = useState<Record<string, ChatMessage[]>>(
    () => readGuestChat().messagesByConv,
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerCategory, setComposerCategory] = useState<PostCategory>('pitch');
  const [composerMediaTab, setComposerMediaTab] = useState<'none' | 'upload' | 'link'>('none');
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

  // Persist local guest chat threads & messages across reloads (never writes cloud threads)
  useEffect(() => {
    try {
      const localIds = new Set(localConversations.map((c) => c.conversationId));
      const localMsgs: Record<string, ChatMessage[]> = {};
      for (const [cid, list] of Object.entries(chatMessagesByConv)) {
        if (localIds.has(cid)) localMsgs[cid] = list;
      }
      window.localStorage.setItem(
        GUEST_CHAT_KEY,
        JSON.stringify({ conversations: localConversations, messagesByConv: localMsgs }),
      );
    } catch {
      // ignore quota issues
    }
  }, [localConversations, chatMessagesByConv]);

  // Persist guest preview state locally when signed out (strip transient blob: video URLs)
  useEffect(() => {
    if (!authReady || firebaseUser) return;
    try {
      const safePosts = posts.map((p) => {
        const cleanMedia = p.mediaUrl && p.mediaUrl.startsWith('blob:') ? '' : p.mediaUrl;
        const cleanImg = p.imageUrl && p.imageUrl.startsWith('blob:') ? '' : p.imageUrl;
        return cleanMedia === p.mediaUrl && cleanImg === p.imageUrl
          ? p
          : { ...p, mediaUrl: cleanMedia, imageUrl: cleanImg, mediaType: cleanMedia ? p.mediaType : '' };
      });
      window.localStorage.setItem(
        LOCAL_KEY,
        JSON.stringify({
          profile,
          posts: safePosts,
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
        setFeedBaselineMs(readSavedCursor(user.uid));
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

    const unsubConversations = subscribeUserConversations(
      uid,
      (cloudConvos) => {
        setCloudConversations(cloudConvos);
      },
      handleStreamError('messages'),
    );

    return () => {
      unsubPosts();
      unsubMembers();
      unsubOwnProfile();
      unsubPrivate();
      unsubConnections();
      unsubAi();
      unsubConversations();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid]);

  // Real-time messages listener for the active cloud conversation
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser?.uid ||
      profileReadyUid !== firebaseUser.uid ||
      !activeConversationId
    ) {
      return;
    }
    const isCloudConvo = cloudConversations.some((c) => c.conversationId === activeConversationId);
    if (!isCloudConvo) return;

    const activeConvo = cloudConversations.find((c) => c.conversationId === activeConversationId);
    if (activeConvo) {
      markCloudConversationRead(activeConvo, firebaseUser.uid);
    }

    const unsub = subscribeConversationMessages(
      activeConversationId,
      (msgs) => {
        setChatMessagesByConv((prev) => ({ ...prev, [activeConversationId]: msgs }));
      },
      () => showNotice('Live chat sync interrupted.', 'error'),
    );
    return unsub;
  }, [authReady, firebaseUser?.uid, profileReadyUid, activeConversationId, cloudConversations]);

  // Batch-load immutable compressed image blobs for cloud posts that have attached media
  useEffect(() => {
    const missing = posts
      .filter(
        (p) =>
          p.source === 'cloud' &&
          p.hasMediaBlob &&
          !postMediaMap[p.postId] &&
          !fetchedMediaIdsRef.current.has(p.postId),
      )
      .map((p) => p.postId);
    if (missing.length === 0) return;

    for (const id of missing) fetchedMediaIdsRef.current.add(id);
    let active = true;
    fetchPostMediaByIds(missing).then((loaded) => {
      if (!active || Object.keys(loaded).length === 0) return;
      setPostMediaMap((prev) => ({ ...prev, ...loaded }));
    });
    return () => {
      active = false;
    };
  }, [posts, postMediaMap]);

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

  const allConversations = useMemo<ChatConversation[]>(() => {
    const merged = new Map<string, ChatConversation>();
    for (const c of localConversations) merged.set(c.conversationId, c);
    for (const c of cloudConversations) merged.set(c.conversationId, c);
    return Array.from(merged.values()).sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
  }, [localConversations, cloudConversations]);

  const unreadMessagesCount = useMemo(
    () => getUnreadMessagesCount(allConversations, profile.userId),
    [allConversations, profile.userId],
  );

  const stats = useMemo(
    () => computeCommunityStats(allPosts, members, connections, profile.userId),
    [allPosts, members, connections, profile.userId],
  );

  const { ranked: rankedFeed, unseenIds } = useMemo(() => {
    const byCategory = filterPosts(allPosts, feedCategory, searchQuery);
    const byRole = filterPostsByRole(byCategory, feedRoleFilter);
    return rankFeedAlgorithmically(byRole, {
      userRole: profile.role,
      personaLabel: onboardingPersona,
      interests: onboardingInterests,
      lastViewedPostMs: feedBaselineMs,
    });
  }, [allPosts, feedCategory, feedRoleFilter, searchQuery, profile.role, onboardingPersona, onboardingInterests, feedBaselineMs]);

  const visibleFeed = useMemo(
    () => rankedFeed.slice(0, visibleCount),
    [rankedFeed, visibleCount],
  );
  const hasMoreFeed = visibleCount < rankedFeed.length;

  // Reset visible slice when user switches feed tabs, role filter, or search query
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_POSTS);
  }, [feedCategory, feedRoleFilter, searchQuery]);

  // Persist highest seen post timestamp after initial feed load so subsequent visits float newer posts to top
  useEffect(() => {
    if (allPosts.length === 0) return;
    const latestMs = allPosts.reduce((max, p) => Math.max(max, p.createdAtMs || 0), 0);
    if (latestMs > 0 && readSavedCursor(profile.userId) === 0) {
      writeSavedCursor(profile.userId, latestMs);
    }
  }, [allPosts, profile.userId]);

  // Track scroll depth to surface "Jump to top" banner for newly arrived posts
  useEffect(() => {
    const onScroll = () => setIsScrolledDown(window.scrollY > 360);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Endless scroll IntersectionObserver: expands window smoothly and pulls fresh ecosystem items near the end
  useEffect(() => {
    if (showOnboarding || showAuthPage || activeView !== 'feed' || rankedFeed.length === 0) return;
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (visibleCount < rankedFeed.length) {
          setIsLoadingMore(true);
          window.setTimeout(() => {
            setVisibleCount((prev) => Math.min(prev + LOAD_MORE_STEP, rankedFeed.length));
            setIsLoadingMore(false);
          }, 160);
        }
        // Soft background refresh when user scrolls near the bottom
        const now = Date.now();
        if (
          visibleCount >= rankedFeed.length - 3 &&
          now - lastEndSyncMsRef.current > 15_000
        ) {
          lastEndSyncMsRef.current = now;
          triggerAgentSync()
            .then((res) => {
              if (res.posts.length > 0) setWebPosts(res.posts);
            })
            .catch(() => {
              // stay silent on network flakiness
            });
        }
      },
      { rootMargin: '420px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [showOnboarding, showAuthPage, activeView, visibleCount, rankedFeed.length]);

  const handleCatchUpFeed = () => {
    const latestMs = allPosts.reduce((max, p) => Math.max(max, p.createdAtMs || 0), 0);
    if (latestMs > 0) {
      writeSavedCursor(profile.userId, latestMs);
      setFeedBaselineMs(latestMs);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManualFeedRefresh = async () => {
    setIsRefreshingFeed(true);
    try {
      const res = await triggerAgentSync();
      if (res.posts.length > 0) {
        setWebPosts(res.posts);
        showNotice(`Synced ${res.posts.length} live ecosystem posts.`);
      } else {
        showNotice('Feed is up to date.');
      }
    } catch {
      showNotice('Feed is up to date.');
    } finally {
      setIsRefreshingFeed(false);
    }
  };

  const featuredPitch = useMemo(() => {
    const pitches = allPosts.filter((p) => p.category === 'pitch');
    const topFeedId = rankedFeed[0]?.postId;
    return pitches.find((p) => p.postId !== topFeedId) || pitches[0] || null;
  }, [allPosts, rankedFeed]);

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
      setOnboardingPersona(prefs.personaLabel || '');
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      } catch {
        // ignore storage errors
      }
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
    setCloudConversations([]);
    setActiveConversationId(null);
    setProfile(GUEST_PROFILE);
    setFeedBaselineMs(readSavedCursor(GUEST_PROFILE.userId));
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
    opts?: { initialMediaTab?: 'none' | 'upload' | 'link' },
  ) => {
    setComposerCategory(category);
    setComposerPrefill(prefill ?? null);
    setComposerMediaTab(opts?.initialMediaTab ?? 'none');
    setComposerOpen(true);
  };

  const handlePublishPost = async (payload: PublishPostPayload) => {
    if (firebaseUser) {
      const created = await createCloudPost(profile, payload);
      if (payload.mediaBlobDataUrl) {
        setPostMediaMap((prev) => ({ ...prev, [created.postId]: payload.mediaBlobDataUrl! }));
      }
      setPosts((prev) =>
        prev.some((p) => p.postId === created.postId) ? prev : [created, ...prev],
      );
      showNotice('Published live to Core Joint.');
    } else {
      const now = Date.now();
      const mediaSrc = payload.mediaBlobDataUrl || payload.mediaUrl || payload.imageUrl;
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
        imageUrl: payload.mediaType === 'image' ? mediaSrc : payload.imageUrl,
        mediaUrl: mediaSrc,
        mediaType: payload.mediaType,
        hasMediaBlob: Boolean(payload.mediaBlobDataUrl),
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
    setFeedRoleFilter('all');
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
      mediaUrl: '',
      mediaType: '',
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

  // Direct Messaging handlers
  const handleStartConversation = async (target: MemberProfile) => {
    if (target.userId === profile.userId) return;
    const isSeedTarget = target.userId.startsWith('seed_');
    if (firebaseUser && !isSeedTarget) {
      try {
        const convo = await ensureCloudConversation(profile, target);
        setCloudConversations((prev) =>
          prev.some((c) => c.conversationId === convo.conversationId) ? prev : [convo, ...prev],
        );
        setActiveConversationId(convo.conversationId);
        setActiveView('messages');
        return;
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to open chat.', 'error');
        return;
      }
    }

    const conversationId = makeConversationId(profile.userId, target.userId);
    const existing = localConversations.find((c) => c.conversationId === conversationId);
    if (!existing) {
      const [partA, partB] =
        profile.userId < target.userId ? [profile, target] : [target, profile];
      const now = Date.now();
      const created: ChatConversation = {
        conversationId,
        participantIds: [partA.userId, partB.userId],
        participantAId: partA.userId,
        participantBId: partB.userId,
        participantAName: partA.displayName,
        participantARole: partA.role,
        participantAAvatarUrl: partA.avatarUrl,
        participantBName: partB.displayName,
        participantBRole: partB.role,
        participantBAvatarUrl: partB.avatarUrl,
        lastMessageText: '',
        lastMessageSenderId: '',
        lastMessageAtMs: now,
        unreadForA: 0,
        unreadForB: 0,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setLocalConversations((prev) => [created, ...prev]);
    }
    setActiveConversationId(conversationId);
    setActiveView('messages');
    if (firebaseUser && isSeedTarget) {
      showNotice('Started locally. Real-time cloud chat connects registered members.');
    }
  };

  const handleMessageFromPost = async (post: FeedPost) => {
    if (post.authorId === profile.userId || post.source === 'web') return;
    const found = members.find((m) => m.userId === post.authorId);
    if (found) {
      await handleStartConversation(found);
      return;
    }
    await handleStartConversation({
      userId: post.authorId,
      visibility: 'public',
      displayName: post.authorName,
      handle: post.authorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'member',
      role: post.authorRole,
      headline: post.authorHeadline,
      bio: '',
      focus: post.tags[0] || 'Technology',
      seeking: '',
      offering: '',
      location: '',
      avatarUrl: post.authorAvatarUrl,
      createdAtMs: post.createdAtMs,
      updatedAtMs: post.updatedAtMs,
    });
  };

  const handleMessageUserId = async (userId: string) => {
    const found = members.find((m) => m.userId === userId);
    if (found) {
      await handleStartConversation(found);
      return;
    }
    const conn = connections.find((c) => c.fromUserId === userId || c.toUserId === userId);
    if (conn) {
      const isFrom = conn.fromUserId === userId;
      await handleStartConversation({
        userId,
        visibility: 'public',
        displayName: isFrom ? conn.fromName : conn.toName,
        handle: (isFrom ? conn.fromName : conn.toName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'member',
        role: isFrom ? conn.fromRole : conn.toRole,
        headline: '',
        bio: '',
        focus: 'Core Joint',
        seeking: '',
        offering: '',
        location: '',
        avatarUrl: '',
        createdAtMs: conn.createdAtMs,
        updatedAtMs: conn.updatedAtMs,
      });
    }
  };

  const handleSendChatMessage = async (
    convo: ChatConversation,
    body: string,
    mediaUrl: string,
  ) => {
    const isCloudConvo = cloudConversations.some((c) => c.conversationId === convo.conversationId);
    if (firebaseUser && isCloudConvo) {
      const sent = await sendCloudChatMessage(convo, profile, body, mediaUrl);
      setChatMessagesByConv((prev) => {
        const list = prev[convo.conversationId] || [];
        if (list.some((m) => m.messageId === sent.messageId)) return prev;
        return { ...prev, [convo.conversationId]: [...list, sent] };
      });
      return;
    }

    const now = Date.now();
    const localMsg: ChatMessage = {
      messageId: makeSafeId('msg'),
      conversationId: convo.conversationId,
      senderId: profile.userId,
      senderName: profile.displayName,
      senderRole: profile.role,
      body,
      mediaUrl,
      mediaType: mediaUrl ? 'image' : '',
      createdAtMs: now,
    };
    setChatMessagesByConv((prev) => ({
      ...prev,
      [convo.conversationId]: [...(prev[convo.conversationId] || []), localMsg],
    }));
    setLocalConversations((prev) =>
      prev.map((c) =>
        c.conversationId === convo.conversationId
          ? {
              ...c,
              lastMessageText: body || 'Shared an image',
              lastMessageSenderId: profile.userId,
              lastMessageAtMs: now,
              updatedAtMs: now,
            }
          : c,
      ),
    );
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
            {SIDEBAR_NAV_ITEMS.map((item) => {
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
                  {item.id === 'messages' && unreadMessagesCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#B3001B] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
                      {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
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
              onClick={() => setActiveView('analytics')}
              aria-label="Open analytics"
              className={`lg:hidden p-2 rounded-xl shrink-0 cursor-pointer transition-colors ${
                activeView === 'analytics'
                  ? 'bg-[#0B0B0B] text-white'
                  : 'bg-[#F5F5F7] text-[#0B0B0B]'
              }`}
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </button>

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
                  onOpenFullComposer={(cat, opts) =>
                    handleOpenComposer(cat, null, { initialMediaTab: opts?.initialMediaTab ?? 'none' })
                  }
                />

                {/* Category Tabs + Role-Voice Filter Row */}
                <div className="space-y-2.5">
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
                      {rankedFeed.length} {rankedFeed.length === 1 ? 'post' : 'posts'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {ROLE_FILTER_CHIPS.map((chip) => (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => setFeedRoleFilter(chip.value)}
                        className={`px-3 py-1.5 text-[11px] font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          feedRoleFilter === chip.value
                            ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                            : 'bg-white text-zinc-600 shadow-rupal-xs hover:text-[#0B0B0B]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Unseen Posts Jump Banner (when scrolled down) */}
                {unseenIds.size > 0 && isScrolledDown && (
                  <div className="sticky top-[4.25rem] lg:top-[5.25rem] z-20 flex justify-center pointer-events-none">
                    <button
                      type="button"
                      onClick={handleCatchUpFeed}
                      className="pointer-events-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B3001B] text-white text-xs font-semibold shadow-rupal-crimson hover:bg-[#900016] transition-all cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {unseenIds.size} new {unseenIds.size === 1 ? 'post' : 'posts'} — Jump to top
                      </span>
                    </button>
                  </div>
                )}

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

                {rankedFeed.length === 0 ? (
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
                        setFeedRoleFilter('all');
                        setSearchQuery('');
                      }}
                      className="px-5 py-2.5 text-xs font-semibold bg-[#0B0B0B] text-white rounded-xl shadow-rupal-dark hover:bg-[#B3001B] cursor-pointer"
                    >
                      Show All Discussions
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 sm:space-y-5">
                    {visibleFeed.map((post) => {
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
                          isNewSinceLastVisit={unseenIds.has(post.postId)}
                          resolvedMediaBlobUrl={postMediaMap[post.postId]}
                          onToggleLike={handleToggleLike}
                          onToggleBack={handleToggleBack}
                          onToggleCollab={handleToggleCollab}
                          onToggleBookmark={handleToggleBookmark}
                          onAddComment={handleAddComment}
                          onExpandComments={handleExpandComments}
                          onCollapseComments={handleCollapseComments}
                          onRoastPitch={(target) => setRoastTarget(target)}
                          onConnectAuthor={handleConnectFromPost}
                          onMessageAuthor={post.source === 'web' ? undefined : handleMessageFromPost}
                          onOpenProfile={post.source === 'web' ? undefined : handleOpenProfile}
                        />
                      );
                    })}

                    {/* Endless Scroll Sentinel */}
                    <div ref={sentinelRef} className="pt-2 pb-4">
                      {isLoadingMore || hasMoreFeed ? (
                        <div className="bg-white rounded-2xl shadow-rupal-sm p-4 space-y-2.5 animate-pulse">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-[#F5F5F7]" />
                            <div className="space-y-1.5 flex-1">
                              <div className="h-3 w-32 rounded-full bg-[#F5F5F7]" />
                              <div className="h-2.5 w-24 rounded-full bg-[#F5F5F7]" />
                            </div>
                          </div>
                          <div className="h-3 w-3/4 rounded-full bg-[#F5F5F7]" />
                          <div className="h-3 w-1/2 rounded-full bg-[#F5F5F7]" />
                        </div>
                      ) : (
                        <div className="bg-white rounded-2xl shadow-rupal-xs px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
                          <p className="text-xs font-medium text-zinc-500">
                            Showing all {rankedFeed.length} posts · New signals sync automatically
                          </p>
                          <button
                            type="button"
                            onClick={handleManualFeedRefresh}
                            disabled={isRefreshingFeed}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#0B0B0B] hover:bg-[#0B0B0B] hover:text-white transition-all cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${isRefreshingFeed ? 'animate-spin' : ''}`}
                              aria-hidden="true"
                            />
                            <span>{isRefreshingFeed ? 'Syncing...' : 'Refresh Feed'}</span>
                          </button>
                        </div>
                      )}
                    </div>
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

          {activeView === 'messages' && (
            <MessagesView
              currentUser={profile}
              members={members}
              conversations={allConversations}
              activeConversationId={activeConversationId}
              messages={activeConversationId ? chatMessagesByConv[activeConversationId] || [] : []}
              isSignedIn={Boolean(firebaseUser)}
              onSelectConversation={(cid) => setActiveConversationId(cid)}
              onStartConversation={handleStartConversation}
              onSendMessage={handleSendChatMessage}
              onOpenProfile={handleOpenProfile}
              onOpenAuth={handleOpenAuthPage}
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
              onMessageMember={handleStartConversation}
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
              onMessageUserId={handleMessageUserId}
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
              onMessageMember={handleStartConversation}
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
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer px-0.5 ${
                isActive ? 'text-[#FF6B7F]' : 'text-zinc-400'
              }`}
            >
              <span className="relative">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {item.id === 'messages' && unreadMessagesCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#B3001B]"
                    aria-label={`${unreadMessagesCount} unread messages`}
                  />
                )}
              </span>
              <span className="truncate">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <ComposerModal
        open={composerOpen}
        defaultCategory={composerCategory}
        initialMediaTab={composerMediaTab}
        prefill={composerPrefill}
        currentUserRole={profile.role}
        isSignedIn={Boolean(firebaseUser)}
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
