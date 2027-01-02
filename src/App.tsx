import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowUp,
  ExternalLink,
  Flame,
  Handshake,
  Home,
  Menu,
  MessageCircle,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  Shield,
  Sparkles,
  User as UserIcon,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  isFirebaseConfigured,
  resetUserPassword,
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
  adminDeletePost,
  adminUpdateMemberFlags,
  adminUpdatePostFlags,
  createCloudComment,
  createCloudConnection,
  createCloudPost,
  createPartnerInquiry,
  deleteCloudAiOutput,
  deleteCloudConnection,
  deleteSponsorSlot,
  ensureCloudConversation,
  ensureUserProfileAndAccount,
  fetchPostMediaByIds,
  fetchProfileMediaByUserIds,
  markCloudConversationRead,
  respondCloudConnection,
  saveBookmarksCloud,
  saveCloudAiOutput,
  savePlatformSettings,
  saveSponsorSlot,
  sendCloudChatMessage,
  subscribeAdminAuditLogs,
  subscribeCloudMembers,
  subscribeCloudPosts,
  subscribeConversationMessages,
  subscribeOwnProfile,
  subscribePartnerInquiries,
  subscribePlatformSettings,
  subscribePostComments,
  subscribePrivateAccount,
  subscribeSponsorSlots,
  subscribeUserAiOutputs,
  subscribeUserConnections,
  subscribeUserConversations,
  subscribeUserLikeForPost,
  toggleCloudLike,
  updateCloudProfile,
  updatePartnerInquiryStatus,
} from './services/firestoreService';
import {
  ADMIN_EMAIL,
  buildNotificationItems,
  computeCommunityStats,
  computeEcosystemPresence,
  DEFAULT_PLATFORM_SETTINGS,
  filterPosts,
  filterPostsByRole,
  getConnectionStateForMember,
  getUnreadMessagesCount,
  isAdminEmail,
  isBoilerplateStubBody,
  isPostInYearRange,
  isSafeHttpsUrl,
  isVirtualUserId,
  makeConnectionId,
  makeConversationId,
  makeSafeId,
  rankFeedAlgorithmically,
  ROLE_LABELS,
  synthesizeVirtualMembersFromPosts,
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
import { PostDetailView } from './components/PostDetailView';
import { MonetizationView } from './components/MonetizationView';
import { AdminView } from './components/AdminView';
import { QuickComposerCard } from './components/QuickComposerCard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ThemeToggle } from './components/ThemeToggle';
import { NotificationBell } from './components/NotificationBell';
import { SharePostModal } from './components/SharePostModal';
import { SettingsView, type NotificationPrefs } from './components/SettingsView';
import { fetchAgentPosts, fetchExternalComments, triggerAgentSync } from './services/aiClient';
import type {
  AdminAuditLog,
  AiLabMode,
  AiLabRecord,
  AppView,
  ChatConversation,
  ChatMessage,
  ConnectionRecord,
  ExternalComment,
  FeedPost,
  FileAttachmentPayload,
  InquiryStatus,
  MemberProfile,
  NotificationItem,
  OnboardingPreferences,
  PartnerInquiry,
  PartnerPlan,
  PlatformSettings,
  PostCategory,
  PostComment,
  PostReactionState,
  RecentInteractionSignal,
  SponsorSlot,
  ThemeMode,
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
  { id: 'connections', label: 'Network', icon: UserCheck },
];

const MOBILE_NAV_ITEMS: { id: AppView; label: string; shortLabel?: string; icon: typeof Home }[] = [
  { id: 'feed', label: 'Feed', icon: Home },
  { id: 'messages', label: 'Chat', shortLabel: 'Chat', icon: MessageCircle },
  { id: 'connections', label: 'Network', icon: UserCheck },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

const FEED_TABS: { value: PostCategory | 'all' | 'web'; label: string; shortLabel?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pitch', label: 'Pitches' },
  { value: 'build_log', label: 'Builds', shortLabel: 'Builds' },
  { value: 'thesis', label: 'Wealth Joint', shortLabel: 'Wealth' },
  { value: 'question', label: 'Q&A' },
  { value: 'web', label: 'Discover', shortLabel: 'Discover' },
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
  'post-detail': 'Post Details',
  partner: 'Partner & Pro',
  settings: 'Settings',
  admin: 'Admin Dashboard',
};

function stableSeedHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

const LOCAL_KEY = 'core_joint_guest_state_v1';
const WEB_REACTIONS_KEY = 'core_joint_web_reactions_v1';
const ONBOARDING_KEY = 'core_joint_onboarded_v1';
const PREFS_KEY = 'core_joint_prefs_v1';
const POST_REACTIONS_KEY = 'core_joint_post_reactions_v1';
const FEED_CURSOR_PREFIX = 'core_joint_feed_cursor_v1_';
const GUEST_CHAT_KEY = 'core_joint_guest_chat_v1';
const THEME_KEY = 'cj_theme';
const NOTIF_READ_KEY = 'cj_notif_read_v1';
const NOTIF_PREFS_KEY = 'cj_notif_prefs_v1';
const RECENT_INTERACTIONS_KEY = 'cj_recent_interactions_v1';
const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  connections: true,
  messages: true,
  replies: true,
  newPosts: true,
};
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
  const initialPostParam = getInitialQueryParam('post');

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (initialViewParam === 'onboarding') return true;
    if (initialViewParam === 'auth' || initialPostParam) return false;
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
    if (initialPostParam) return 'post-detail';
    if (
      initialViewParam === 'pitches' ||
      initialViewParam === 'messages' ||
      initialViewParam === 'people' ||
      initialViewParam === 'ai-lab' ||
      initialViewParam === 'connections' ||
      initialViewParam === 'profile' ||
      initialViewParam === 'partner' ||
      initialViewParam === 'settings' ||
      initialViewParam === 'admin'
    ) {
      return initialViewParam;
    }
    return 'feed';
  });
  const [previousView, setPreviousView] = useState<AppView>('feed');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(() => initialPostParam);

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
  const [profileMediaMap, setProfileMediaMap] = useState<Record<string, { avatar?: string; cover?: string }>>({});
  const fetchedProfileMediaIdsRef = useRef<Set<string>>(new Set());
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [sponsorSlots, setSponsorSlots] = useState<SponsorSlot[]>([]);
  const [partnerInquiries, setPartnerInquiries] = useState<PartnerInquiry[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLog[]>([]);
  const [webPosts, setWebPosts] = useState<FeedPost[]>([]);
  const [externalCommentsByPost, setExternalCommentsByPost] = useState<Record<string, ExternalComment[]>>({});
  const [externalCommentsMeta, setExternalCommentsMeta] = useState<
    Record<string, { loading: boolean; error: string; syncedAtMs: number | null }>
  >({});
  const externalCommentsInFlightRef = useRef<Set<string>>(new Set());
  const externalCommentsAttemptedRef = useRef<Set<string>>(new Set());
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
  const [recentInteractions, setRecentInteractions] = useState<RecentInteractionSignal[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_INTERACTIONS_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? (parsed as RecentInteractionSignal[]).slice(0, 25) : [];
    } catch {
      return [];
    }
  });
  const recentInteractionsRef = useRef<RecentInteractionSignal[]>(recentInteractions);
  const [rankingEpoch, setRankingEpoch] = useState(0);
  const frozenFeedOrderRef = useRef<{ key: string; ids: string[] }>({ key: '', ids: [] });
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
  const [shareTarget, setShareTarget] = useState<FeedPost | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    try {
      return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(NOTIF_READ_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => {
    try {
      const raw = window.localStorage.getItem(NOTIF_PREFS_KEY);
      if (!raw) return DEFAULT_NOTIF_PREFS;
      const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
      return {
        connections: parsed.connections !== false,
        messages: parsed.messages !== false,
        replies: parsed.replies !== false,
        newPosts: parsed.newPosts !== false,
      };
    } catch {
      return DEFAULT_NOTIF_PREFS;
    }
  });
  const [notice, setNotice] = useState<{ text: string; tone: 'default' | 'error' } | null>(null);
  const preferredRoleRef = useRef<UserRole>('founder');

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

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

  // Silent automatic 5-second background sync across connected community forums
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

  // Load saved local preferences on mount (never load stagnant seed posts)
  useEffect(() => {
    const saved = readGuestState();
    if (saved.posts && saved.posts.length > 0) {
      const nonSeed = saved.posts.filter((p) => p.source !== 'seed' && !p.postId.startsWith('seed_'));
      if (nonSeed.length > 0) setPosts(nonSeed);
    }
    if (saved.likedIds) setLikedIds(saved.likedIds);
    if (saved.bookmarkedIds) setBookmarkedIds(saved.bookmarkedIds);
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
          showNotice(`Welcome to Core Joint, ${userProf.displayName}.`);
        }
      } catch (err) {
        const now = Date.now();
        const rawHandle = (user.email?.split('@')[0] || user.displayName || 'builder')
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_')
          .slice(0, 22);
        const fallbackRole = preferredRoleRef.current || 'founder';
        setProfile({
          userId: user.uid,
          visibility: 'public',
          displayName: user.displayName || user.email?.split('@')[0] || 'Core Joint Builder',
          handle: rawHandle.length >= 2 ? rawHandle : 'builder',
          role: fallbackRole,
          headline: `${ROLE_LABELS[fallbackRole]} on Core Joint`,
          bio: 'Building ventures and connecting across Core Joint.',
          focus: 'Startups & Software',
          seeking: 'Investors, co-builders, and mentors',
          offering: 'Fresh product feedback',
          location: 'Global',
          avatarUrl: user.photoURL || '',
          createdAtMs: now,
          updatedAtMs: now,
        });
        setProfileReadyUid(null);
        setFeedBaselineMs(readSavedCursor(user.uid));
        setShowAuthPage(false);
        const msg = err instanceof Error ? err.message : '';
        showNotice(
          msg.toLowerCase().includes('enable firestore') || msg.toLowerCase().includes('cloud sync')
            ? 'Signed in. Create the Firestore database in Firebase Console to enable live sync.'
            : 'Signed in with partial profile sync.',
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

    const unsubSettings = subscribePlatformSettings((next) => {
      setPlatformSettings(next);
    });

    const unsubSponsors = subscribeSponsorSlots((slots) => {
      setSponsorSlots(slots);
    });

    return () => {
      unsubPosts();
      unsubMembers();
      unsubOwnProfile();
      unsubPrivate();
      unsubConnections();
      unsubAi();
      unsubConversations();
      unsubSettings();
      unsubSponsors();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid]);

  const isAdmin = Boolean(firebaseUser?.emailVerified && isAdminEmail(firebaseUser.email));
  const showAdminNav = Boolean(isAdminEmail(firebaseUser?.email));

  useEffect(() => {
    if (activeView === 'analytics' && !showAdminNav) {
      setActiveView('feed');
    }
  }, [activeView, showAdminNav]);

  const recordPostInteraction = useCallback((post: FeedPost | undefined, weight: number) => {
    if (!post) return;
    const signal: RecentInteractionSignal = {
      postId: post.postId,
      category: post.category,
      authorId: post.authorId,
      tags: Array.isArray(post.tags) ? post.tags.slice(0, 6) : [],
      interactedAtMs: Date.now(),
      weight,
    };
    const next = [signal, ...recentInteractionsRef.current.filter((item) => item.postId !== post.postId)].slice(0, 25);
    recentInteractionsRef.current = next;
    try {
      window.localStorage.setItem(RECENT_INTERACTIONS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const refreshFeedRanking = useCallback(() => {
    setRecentInteractions([...recentInteractionsRef.current]);
    setRankingEpoch((prev) => prev + 1);
  }, []);

  const handleUpdateNotifPrefs = useCallback((next: NotificationPrefs) => {
    setNotifPrefs(next);
    try {
      window.localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleUpdateInterests = useCallback((next: string[]) => {
    const cleaned = next.slice(0, 10);
    setOnboardingInterests(cleaned);
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      const prev = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prev, interests: cleaned }));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleResetFeedSignals = useCallback(() => {
    recentInteractionsRef.current = [];
    setRecentInteractions([]);
    try {
      window.localStorage.removeItem(RECENT_INTERACTIONS_KEY);
    } catch {
      // ignore storage errors
    }
    setRankingEpoch((prev) => prev + 1);
    showNotice('Feed recommendations reset.');
  }, []);

  // Admin-only real-time streams (enforced server-side by Firestore rules)
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || profileReadyUid !== firebaseUser.uid || !isAdmin) {
      setPartnerInquiries([]);
      setAdminAuditLogs([]);
      return;
    }
    const unsubInquiries = subscribePartnerInquiries(setPartnerInquiries);
    const unsubLogs = subscribeAdminAuditLogs(setAdminAuditLogs);
    return () => {
      unsubInquiries();
      unsubLogs();
    };
  }, [authReady, firebaseUser?.uid, profileReadyUid, isAdmin]);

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

  // Batch-load custom profile avatar & cover blobs for members who uploaded them
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) return;
    const candidates = [profile, ...members];
    const missing = candidates
      .filter(
        (m) =>
          !m.userId.startsWith('seed_') &&
          (m.hasCustomAvatar || m.hasCustomCover) &&
          !fetchedProfileMediaIdsRef.current.has(m.userId),
      )
      .map((m) => m.userId);
    if (missing.length === 0) return;

    for (const id of missing) fetchedProfileMediaIdsRef.current.add(id);
    let active = true;
    fetchProfileMediaByUserIds(missing).then((loaded) => {
      if (!active || Object.keys(loaded).length === 0) return;
      setProfileMediaMap((prev) => ({ ...prev, ...loaded }));
    });
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser?.uid, profile, members]);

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

  const resolvedProfile = useMemo<MemberProfile>(() => {
    const custom = profileMediaMap[profile.userId];
    if (!custom) return profile;
    return {
      ...profile,
      avatarUrl: custom.avatar || profile.avatarUrl,
      coverUrl: custom.cover || profile.coverUrl,
    };
  }, [profile, profileMediaMap]);

  const realUsersCount = useMemo(
    () => members.filter((m) => !m.userId.startsWith('seed_')).length,
    [members],
  );

  const ecosystem = useMemo(
    () => computeEcosystemPresence(realUsersCount, platformSettings),
    [realUsersCount, platformSettings],
  );

  const resolvedAllMembers = useMemo<MemberProfile[]>(() => {
    return members.map((m) => {
      const custom = profileMediaMap[m.userId];
      if (!custom) return m;
      return {
        ...m,
        avatarUrl: custom.avatar || m.avatarUrl,
        coverUrl: custom.cover || m.coverUrl,
      };
    });
  }, [members, profileMediaMap]);

  const allDiscoverableMembers = useMemo<MemberProfile[]>(() => {
    const virtualAuthors = synthesizeVirtualMembersFromPosts(webPosts, resolvedAllMembers);
    return [...resolvedAllMembers, ...virtualAuthors];
  }, [resolvedAllMembers, webPosts]);

  const visibleMembers = useMemo<MemberProfile[]>(() => {
    const threshold = Math.round(ecosystem.sampleVisibilityRatio * 1000);
    return allDiscoverableMembers.filter((m) => {
      if (m.userId.startsWith('seed_')) {
        if (!platformSettings.curatedProfilesEnabled || threshold <= 0) return false;
        if (threshold >= 1000) return true;
        return stableSeedHash(m.userId) < threshold;
      }
      if (m.userId.startsWith('web_')) {
        if (!platformSettings.curatedProfilesEnabled) return false;
        return true;
      }
      return true;
    });
  }, [allDiscoverableMembers, ecosystem.sampleVisibilityRatio, platformSettings.curatedProfilesEnabled]);

  const rawAllPosts = useMemo<FeedPost[]>(() => {
    const memberAvatarById = new Map<string, string>();
    for (const m of resolvedAllMembers) {
      if (m.avatarUrl) memberAvatarById.set(m.userId, m.avatarUrl);
    }
    const merged = new Map<string, FeedPost>();
    for (const p of posts) {
      if (p.source === 'seed' || p.postId.startsWith('seed_')) continue;
      if (!isPostInYearRange(p.createdAtMs)) continue;
      if (isBoilerplateStubBody(p.body)) continue;
      const resolvedAvatar = memberAvatarById.get(p.authorId);
      merged.set(p.postId, resolvedAvatar ? { ...p, authorAvatarUrl: resolvedAvatar } : p);
    }
    for (const wp of webPosts) {
      if (!isPostInYearRange(wp.createdAtMs)) continue;
      if (isBoilerplateStubBody(wp.body)) continue;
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
    // Keep Core Joint member & featured posts prioritized ahead of passive web signals
    return Array.from(merged.values()).sort((a, b) => {
      const aFeat = a.isFeatured ? 1 : 0;
      const bFeat = b.isFeatured ? 1 : 0;
      if (aFeat !== bFeat) return bFeat - aFeat;
      const aIsWeb = a.source === 'web' ? 1 : 0;
      const bIsWeb = b.source === 'web' ? 1 : 0;
      if (aIsWeb !== bIsWeb) return aIsWeb - bIsWeb;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [posts, webPosts, webLikedIds, commentsByPost, resolvedAllMembers]);

  const allPosts = useMemo<FeedPost[]>(() => {
    const threshold = Math.round(ecosystem.sampleVisibilityRatio * 1000);
    return rawAllPosts.filter((p) => {
      if (p.isHidden && !isAdmin) return false;
      if (p.source !== 'seed') return true;
      if (!platformSettings.curatedThreadsEnabled || threshold <= 0) return false;
      if (threshold >= 1000) return true;
      return stableSeedHash(p.postId) < threshold;
    });
  }, [rawAllPosts, ecosystem.sampleVisibilityRatio, platformSettings.curatedThreadsEnabled, isAdmin]);

  const activeSponsorSlot = useMemo<SponsorSlot | null>(() => {
    if (!platformSettings.sponsoredSlotsEnabled) return null;
    return sponsorSlots.find((s) => s.active && isSafeHttpsUrl(s.ctaUrl)) || null;
  }, [platformSettings.sponsoredSlotsEnabled, sponsorSlots]);

  const selectedDetailPost = useMemo<FeedPost | null>(() => {
    if (!selectedPostId) return null;
    return rawAllPosts.find((p) => p.postId === selectedPostId) || null;
  }, [selectedPostId, rawAllPosts]);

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

  const notifications = useMemo<NotificationItem[]>(
    () =>
      buildNotificationItems({
        currentUserId: resolvedProfile.userId,
        connections,
        conversations: allConversations,
        posts: rawAllPosts,
        commentsByPost,
        readIds: readNotifIds,
      }).filter((item) => {
        if (item.kind === 'connection') return notifPrefs.connections;
        if (item.kind === 'message') return notifPrefs.messages;
        if (item.kind === 'reply' || item.kind === 'comment') return notifPrefs.replies;
        if (item.kind === 'post') return notifPrefs.newPosts;
        return true;
      }),
    [resolvedProfile.userId, connections, allConversations, rawAllPosts, commentsByPost, readNotifIds, notifPrefs],
  );

  const persistReadNotifIds = useCallback((ids: string[]) => {
    const capped = Array.from(new Set(ids)).slice(-120);
    setReadNotifIds(capped);
    try {
      window.localStorage.setItem(NOTIF_READ_KEY, JSON.stringify(capped));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    persistReadNotifIds([...readNotifIds, ...notifications.map((n) => n.id)]);
  }, [notifications, readNotifIds, persistReadNotifIds]);

  const handleSelectNotification = useCallback(
    (item: NotificationItem) => {
      if (!readNotifIds.includes(item.id)) {
        persistReadNotifIds([...readNotifIds, item.id]);
      }
      if (item.targetView === 'post-detail' && item.postId) {
        const targetPost = rawAllPosts.find((p) => p.postId === item.postId);
        if (targetPost) {
          handleOpenPostDetail(targetPost);
          return;
        }
      }
      if (item.targetView === 'messages' && item.conversationId) {
        setActiveConversationId(item.conversationId);
        setActiveView('messages');
        return;
      }
      if (item.targetView === 'connections') {
        setActiveView('connections');
        return;
      }
      if (item.userId) {
        handleOpenProfile(item.userId);
      }
    },
    [readNotifIds, persistReadNotifIds, rawAllPosts],
  );

  const stats = useMemo(
    () => computeCommunityStats(allPosts, visibleMembers, connections, profile.userId),
    [allPosts, visibleMembers, connections, profile.userId],
  );

  const { ranked: rankedFeed, unseenIds } = useMemo(() => {
    const byCategory = filterPosts(allPosts, feedCategory, searchQuery);
    const byRole = filterPostsByRole(byCategory, feedRoleFilter);
    const freshRank = rankFeedAlgorithmically(byRole, {
      userRole: profile.role,
      personaLabel: onboardingPersona,
      interests: onboardingInterests,
      lastViewedPostMs: feedBaselineMs,
      recentInteractions,
    });
    const orderKey = `${feedCategory}|${feedRoleFilter}|${searchQuery}|${profile.role}|${feedBaselineMs}|${rankingEpoch}`;
    if (frozenFeedOrderRef.current.key !== orderKey) {
      frozenFeedOrderRef.current = {
        key: orderKey,
        ids: freshRank.ranked.map((p) => p.postId),
      };
      return freshRank;
    }
    // Keep existing posts locked in their current screen positions so likes/comments never jump posts
    const byId = new Map(byRole.map((p) => [p.postId, p]));
    const locked: FeedPost[] = [];
    const seenIds = new Set<string>();
    for (const id of frozenFeedOrderRef.current.ids) {
      const match = byId.get(id);
      if (match) {
        locked.push(match);
        seenIds.add(id);
      }
    }
    for (const p of freshRank.ranked) {
      if (!seenIds.has(p.postId)) {
        locked.push(p);
        frozenFeedOrderRef.current.ids.push(p.postId);
      }
    }
    return { ranked: locked, unseenIds: freshRank.unseenIds };
  }, [allPosts, feedCategory, feedRoleFilter, searchQuery, profile.role, onboardingPersona, onboardingInterests, feedBaselineMs, recentInteractions, rankingEpoch]);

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
    refreshFeedRanking();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleManualFeedRefresh = async () => {
    setIsRefreshingFeed(true);
    try {
      const res = await triggerAgentSync();
      if (res.posts.length > 0) {
        setWebPosts(res.posts);
        showNotice('Feed updated.');
      } else {
        showNotice('Feed is up to date.');
      }
    } catch {
      showNotice('Feed is up to date.');
    } finally {
      refreshFeedRanking();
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
      visibleMembers
        .filter((m) => m.userId !== resolvedProfile.userId)
        .filter((m) => getConnectionStateForMember(connections, resolvedProfile.userId, m.userId).status === 'none')
        .slice(0, 3),
    [visibleMembers, connections, resolvedProfile.userId],
  );

  const bookmarkedPosts = useMemo(
    () => allPosts.filter((p) => bookmarkedIds.includes(p.postId)),
    [allPosts, bookmarkedIds],
  );

  const viewedProfileMember = useMemo<MemberProfile>(() => {
    if (!selectedProfileId || selectedProfileId === resolvedProfile.userId) return resolvedProfile;
    const found = allDiscoverableMembers.find((m) => m.userId === selectedProfileId);
    if (found) return found;
    // Synthesize safe display stub from author post data
    const authorPost = rawAllPosts.find((p) => p.authorId === selectedProfileId);
    if (authorPost) {
      return {
        userId: authorPost.authorId,
        visibility: 'public',
        displayName: authorPost.authorName,
        handle: authorPost.authorName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'member',
        role: authorPost.authorRole,
        headline: authorPost.authorHeadline,
        bio: `Active ${ROLE_LABELS[authorPost.authorRole].toLowerCase()} on Core Joint.`,
        focus: authorPost.tags[0] || 'Technology',
        seeking: 'Collaborators and feedback',
        offering: 'Insights and discussion',
        location: 'Global',
        avatarUrl: authorPost.authorAvatarUrl,
        createdAtMs: authorPost.createdAtMs,
        updatedAtMs: authorPost.updatedAtMs,
      };
    }
    // Synthesize safe profile stub if clicking a synced commenter handle
    if (selectedProfileId.startsWith('web_comment_')) {
      const targetHandle = selectedProfileId.replace('web_comment_', '');
      for (const [postId, extList] of Object.entries(externalCommentsByPost)) {
        const match = extList.find((c) => {
          const h = c.authorName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 22) || 'member';
          return h === targetHandle;
        });
        if (match) {
          const parentPost = rawAllPosts.find((p) => p.postId === postId);
          return {
            userId: selectedProfileId,
            visibility: 'public',
            displayName: match.authorName,
            handle: targetHandle,
            role: 'founder',
            headline: `Community Contributor · ${match.sourceName || parentPost?.sourceName || 'Core Joint'}`,
            bio: `Participated in "${parentPost?.title || 'a community discussion'}" on Core Joint.`,
            focus: parentPost?.tags[0] || 'Startups',
            seeking: 'Constructive feedback & peers',
            offering: 'Community insights',
            location: 'Global',
            avatarUrl: '',
            createdAtMs: match.createdAtMs,
            updatedAtMs: match.createdAtMs,
          };
        }
      }
    }
    return resolvedProfile;
  }, [selectedProfileId, resolvedProfile, allDiscoverableMembers, rawAllPosts, externalCommentsByPost]);

  const loadExternalCommentsForPost = useCallback(async (post: FeedPost, silent = false) => {
    if (post.source !== 'web' || !post.sourceUrl || !isSafeHttpsUrl(post.sourceUrl)) return;
    if (externalCommentsInFlightRef.current.has(post.postId)) return;
    externalCommentsInFlightRef.current.add(post.postId);

    if (!silent) {
      setExternalCommentsMeta((prev) => ({
        ...prev,
        [post.postId]: {
          loading: true,
          error: '',
          syncedAtMs: prev[post.postId]?.syncedAtMs ?? null,
        },
      }));
    }

    try {
      const res = await fetchExternalComments(post.sourceUrl, post.sourceName || '');
      setExternalCommentsByPost((prev) => ({
        ...prev,
        [post.postId]: res.comments || [],
      }));
      setExternalCommentsMeta((prev) => ({
        ...prev,
        [post.postId]: {
          loading: false,
          error: '',
          syncedAtMs: res.syncedAtMs || Date.now(),
        },
      }));
    } catch (err) {
      setExternalCommentsMeta((prev) => ({
        ...prev,
        [post.postId]: {
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to sync replies right now.',
          syncedAtMs: prev[post.postId]?.syncedAtMs ?? null,
        },
      }));
    } finally {
      externalCommentsInFlightRef.current.delete(post.postId);
    }
  }, []);

  // Pre-sync replies in the background for visible synced posts (once per post) so comment counts & threads stay live
  useEffect(() => {
    if (activeView !== 'feed' && activeView !== 'pitches') return;
    const targets = visibleFeed
      .filter((p) => p.source === 'web' && isSafeHttpsUrl(p.sourceUrl))
      .filter((p) => !externalCommentsAttemptedRef.current.has(p.postId))
      .slice(0, 6);
    if (targets.length === 0) return;
    targets.forEach((post) => {
      externalCommentsAttemptedRef.current.add(post.postId);
      void loadExternalCommentsForPost(post, true);
    });
  }, [activeView, visibleFeed, loadExternalCommentsForPost]);

  const navigateView = (nextView: AppView) => {
    if (activeView === 'post-detail' && nextView !== 'post-detail') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('post');
        window.history.replaceState({}, '', url.pathname + url.search);
      } catch {
        // ignore URL mutation errors
      }
    }
    setActiveView(nextView);
  };

  const handleOpenProfile = (userId: string) => {
    if (activeView !== 'profile') {
      setPreviousView(activeView);
    }
    setSelectedProfileId(userId);
    navigateView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPostDetail = (post: FeedPost) => {
    if (activeView !== 'post-detail') {
      setPreviousView(activeView);
    }
    setSelectedPostId(post.postId);
    recordPostInteraction(post, 1.0);
    if (firebaseUser && post.source === 'cloud') {
      setExpandedCloudPostIds((prev) => (prev.includes(post.postId) ? prev : [...prev, post.postId]));
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('post', post.postId);
      window.history.replaceState({}, '', url.pathname + url.search);
    } catch {
      // ignore URL mutation errors
    }
    setActiveView('post-detail');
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
    showNotice('Signed in with Google.');
  };

  const handleEmailSignIn = async (email: string, password: string, preferredRole: UserRole) => {
    preferredRoleRef.current = preferredRole;
    await signInWithEmail(email, password);
    markOnboardingDone();
    setShowAuthPage(false);
    showNotice('Signed in.');
  };

  const handleResetPassword = async (email: string) => {
    await resetUserPassword(email);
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
    setPartnerInquiries([]);
    setAdminAuditLogs([]);
    setSponsorSlots([]);
    setPlatformSettings(DEFAULT_PLATFORM_SETTINGS);
    setProfileMediaMap({});
    fetchedProfileMediaIdsRef.current.clear();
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
    setSelectedPostId(null);
    setMobileMenuOpen(false);
    setShowAuthPage(true);
    navigateView('feed');
    showNotice('Signed out securely.');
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
      const created = await createCloudPost(resolvedProfile, payload);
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
      const att = payload.attachment;
      const localPost: FeedPost = {
        postId: makeSafeId('local'),
        visibility: 'public',
        authorId: resolvedProfile.userId,
        authorName: resolvedProfile.displayName,
        authorRole: resolvedProfile.role,
        authorHeadline: resolvedProfile.headline,
        authorAvatarUrl: resolvedProfile.avatarUrl,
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
        hasAttachment: Boolean(att),
        attachmentName: att?.fileName,
        attachmentMimeType: att?.mimeType,
        attachmentSizeBytes: att?.sizeBytes,
        localAttachmentUrl: att?.dataUrl,
        likesCount: 0,
        commentsCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
        source: 'local',
      };
      setPosts((prev) => [localPost, ...prev]);
      showNotice('Posted locally. Sign in to share with the cloud network.');
    }
    navigateView('feed');
    setFeedCategory('all');
    setFeedRoleFilter('all');
    refreshFeedRanking();
  };

  const handleToggleLike = async (post: FeedPost) => {
    recordPostInteraction(post, 2.0);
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
    const label = (post.title || post.body || 'this post').slice(0, 36);
    setReactions((prev) => {
      const exists = prev.backedIds.includes(post.postId);
      const nextIds = exists
        ? prev.backedIds.filter((id) => id !== post.postId)
        : [...prev.backedIds, post.postId];
      showNotice(exists ? 'Backing removed.' : `Backed "${label}".`);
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

  const handleToggleBookmark = async (postId: string) => {
    const exists = bookmarkedIds.includes(postId);
    if (!exists) {
      recordPostInteraction(allPosts.find((p) => p.postId === postId), 2.5);
    }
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

  const handleAddComment = async (
    postId: string,
    body: string,
    replyMeta?: { parentCommentId?: string; replyToAuthorId?: string; replyToAuthorName?: string },
  ) => {
    const post = allPosts.find((p) => p.postId === postId);
    recordPostInteraction(post, 3.0);
    if (firebaseUser && post?.source === 'cloud') {
      setExpandedCloudPostIds((prev) => (prev.includes(postId) ? prev : [...prev, postId]));
      const created = await createCloudComment(postId, profile, body, replyMeta);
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
      ...(replyMeta?.parentCommentId ? { parentCommentId: replyMeta.parentCommentId } : {}),
      ...(replyMeta?.replyToAuthorId ? { replyToAuthorId: replyMeta.replyToAuthorId } : {}),
      ...(replyMeta?.replyToAuthorName ? { replyToAuthorName: replyMeta.replyToAuthorName } : {}),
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

    const isVirtualTarget = isVirtualUserId(target.userId);
    if (firebaseUser && !isVirtualTarget) {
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
    const label = (post.title || post.body || 'post').slice(0, 60);
    const member = allDiscoverableMembers.find((m) => m.userId === post.authorId);
    if (member) {
      await handleSendConnection(member, `Loved your post "${label}" on Core Joint.`);
      return;
    }
    await handleSendConnection(
      {
        userId: post.authorId,
        visibility: 'public',
        displayName: post.authorName,
        handle: post.authorName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'member',
        role: post.authorRole,
        headline: post.authorHeadline,
        bio: '',
        focus: post.tags[0] || 'Technology',
        seeking: '',
        offering: '',
        location: 'Global',
        avatarUrl: post.authorAvatarUrl,
        createdAtMs: post.createdAtMs,
        updatedAtMs: post.updatedAtMs,
      },
      `Loved your post "${label}" on Core Joint.`,
    );
  };

  const handleRespondConnection = async (connectionId: string, status: 'accepted' | 'declined') => {
    const isVirtual = connectionId.includes('seed_') || connectionId.includes('web_');
    if (firebaseUser && !isVirtual) {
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
    const isVirtual = connectionId.includes('seed_') || connectionId.includes('web_');
    if (firebaseUser && !isVirtual) {
      try {
        await deleteCloudConnection(connectionId);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Unable to remove connection.', 'error');
        return;
      }
    }
    setConnections((prev) => prev.filter((c) => c.connectionId !== connectionId));
  };

  const handleSaveProfile = async (
    updated: MemberProfile,
    mediaOptions?: { avatarBlobDataUrl?: string | null; coverBlobDataUrl?: string | null },
  ) => {
    if (firebaseUser) {
      await updateCloudProfile(updated, mediaOptions);
    }
    if (mediaOptions) {
      setProfileMediaMap((prev) => {
        const current = prev[updated.userId] || {};
        const nextEntry = { ...current };
        if (mediaOptions.avatarBlobDataUrl) nextEntry.avatar = mediaOptions.avatarBlobDataUrl;
        else if (mediaOptions.avatarBlobDataUrl === null) delete nextEntry.avatar;
        if (mediaOptions.coverBlobDataUrl) nextEntry.cover = mediaOptions.coverBlobDataUrl;
        else if (mediaOptions.coverBlobDataUrl === null) delete nextEntry.cover;
        return { ...prev, [updated.userId]: nextEntry };
      });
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
    const isVirtualTarget = isVirtualUserId(target.userId);
    if (firebaseUser && !isVirtualTarget) {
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
    if (firebaseUser && isVirtualTarget) {
      showNotice('Started locally. Real-time cloud chat connects registered members.');
    }
  };

  const handleMessageFromPost = async (post: FeedPost) => {
    if (post.authorId === profile.userId) return;
    const found = allDiscoverableMembers.find((m) => m.userId === post.authorId);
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
    const found = allDiscoverableMembers.find((m) => m.userId === userId);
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
    attachment?: FileAttachmentPayload | null,
  ) => {
    const isCloudConvo = cloudConversations.some((c) => c.conversationId === convo.conversationId);
    if (firebaseUser && isCloudConvo) {
      const sent = await sendCloudChatMessage(convo, resolvedProfile, body, mediaUrl, attachment);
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
      senderId: resolvedProfile.userId,
      senderName: resolvedProfile.displayName,
      senderRole: resolvedProfile.role,
      body,
      mediaUrl,
      mediaType: attachment ? 'file' : mediaUrl ? 'image' : '',
      attachmentName: attachment?.fileName,
      attachmentMimeType: attachment?.mimeType,
      attachmentSizeBytes: attachment?.sizeBytes,
      localAttachmentUrl: attachment?.dataUrl,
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
              lastMessageText: body || (attachment ? `Sent file: ${attachment.fileName}` : 'Shared an image'),
              lastMessageSenderId: resolvedProfile.userId,
              lastMessageAtMs: now,
              updatedAtMs: now,
            }
          : c,
      ),
    );
  };

  // Monetization & Admin handlers
  const handleSubmitPartnerInquiry = async (payload: {
    contactName: string;
    contactEmail: string;
    companyName: string;
    plan: PartnerPlan;
    message: string;
  }) => {
    if (!firebaseUser) return;
    await createPartnerInquiry(firebaseUser.uid, payload);
    showNotice('Request sent to Rupal Technologies Limited.');
  };

  const handleAdminSaveSettings = async (next: PlatformSettings) => {
    await savePlatformSettings(next, firebaseUser?.email || ADMIN_EMAIL);
    setPlatformSettings(next);
    showNotice('Platform settings saved.');
  };

  const handleAdminSaveSponsor = async (
    slot: Omit<SponsorSlot, 'slotId' | 'createdAtMs' | 'updatedAtMs'> & { slotId?: string },
  ) => {
    await saveSponsorSlot(slot, firebaseUser?.email || ADMIN_EMAIL);
    showNotice('Sponsor slot saved.');
  };

  const handleAdminDeleteSponsor = async (slotId: string, sponsorName: string) => {
    await deleteSponsorSlot(slotId, sponsorName, firebaseUser?.email || ADMIN_EMAIL);
    showNotice('Sponsor slot removed.');
  };

  const handleAdminUpdateInquiryStatus = async (inquiryId: string, status: InquiryStatus) => {
    await updatePartnerInquiryStatus(inquiryId, status, firebaseUser?.email || ADMIN_EMAIL);
    showNotice(`Inquiry marked ${status}.`);
  };

  const handleAdminUpdatePostFlags = async (
    postId: string,
    flags: { isFeatured?: boolean; isHidden?: boolean },
  ) => {
    await adminUpdatePostFlags(postId, flags, firebaseUser?.email || ADMIN_EMAIL);
    showNotice('Post moderation updated.');
  };

  const handleAdminDeletePost = async (postId: string, title: string) => {
    await adminDeletePost(postId, title, firebaseUser?.email || ADMIN_EMAIL);
    setPosts((prev) => prev.filter((p) => p.postId !== postId));
    showNotice('Post deleted.');
  };

  const handleAdminUpdateMemberFlags = async (
    userId: string,
    displayName: string,
    flags: { role?: UserRole; isVerifiedMember?: boolean; isSuspended?: boolean },
  ) => {
    await adminUpdateMemberFlags(userId, displayName, flags, firebaseUser?.email || ADMIN_EMAIL);
    showNotice(`Updated ${displayName}.`);
  };

  // Auth initialization splash screen (zero guest access flash)
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#0B0B0B] flex flex-col items-center justify-center gap-4 px-6">
        <BrandMark size="md" />
        <div className="w-8 h-8 rounded-full border-2 border-[#B3001B]/25 border-t-[#B3001B] animate-spin" aria-hidden="true" />
        <p className="text-xs font-medium text-zinc-500">Loading Core Joint...</p>
      </div>
    );
  }

  // Strict Auth Gate: Guest browsing removed — every visitor signs in or signs up
  if (!firebaseUser) {
    if (showOnboarding) {
      return (
        <OnboardingPage
          initialRole={profile.role}
          initialInterests={onboardingInterests}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onFinishToAuth={(prefs) => {
            markOnboardingDone(prefs);
            setShowAuthPage(true);
          }}
        />
      );
    }
    return (
      <AuthPage
        isConfigured={isFirebaseConfigured}
        initialRole={profile.role}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onResetPassword={handleResetPassword}
        onOpenOnboarding={() => {
          setShowAuthPage(false);
          setShowOnboarding(true);
        }}
      />
    );
  }

  // Main Elevated Borderless Web & Mobile App Shell
  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#0B0B0B] flex flex-col lg:flex-row">
      {/* Desktop Floating Obsidian Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 xl:w-64 lg:shrink-0 bg-[#0B0B0B] text-white sticky top-4 h-[calc(100dvh-2rem)] my-4 ml-3 xl:ml-4 rounded-3xl shadow-rupal-dark justify-between p-3.5 xl:p-4 overflow-y-auto no-scrollbar">
        <div>
          <div className="h-14 px-2 flex items-center">
            <button
              type="button"
              onClick={() => navigateView('feed')}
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
                  onClick={() => navigateView(item.id)}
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
            {showAdminNav && (
              <button
                type="button"
                onClick={() => navigateView('admin')}
                aria-current={activeView === 'admin' ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'admin'
                    ? 'bg-[#B3001B] text-white shadow-rupal-crimson'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Admin Dashboard</span>
              </button>
            )}
          </nav>
        </div>

        <div className="space-y-2 pt-3">
          <button
            type="button"
            onClick={() => navigateView('settings')}
            aria-current={activeView === 'settings' ? 'page' : undefined}
            className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeView === 'settings'
                ? 'bg-[#B3001B] text-white'
                : 'text-zinc-300 bg-white/6 hover:bg-white/12 hover:text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() => navigateView('partner')}
            className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeView === 'partner'
                ? 'bg-[#B3001B] text-white'
                : 'text-zinc-300 bg-white/6 hover:bg-white/12 hover:text-white'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Partner & Pro</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenProfile(resolvedProfile.userId)}
            className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-white/8 hover:bg-white/12 transition-colors text-left cursor-pointer"
          >
            <Avatar
              name={resolvedProfile.displayName}
              src={resolvedProfile.avatarUrl}
              role={resolvedProfile.role}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{resolvedProfile.displayName}</p>
              <p className="text-xs text-zinc-400 truncate">
                {ROLE_LABELS[resolvedProfile.role]}
              </p>
            </div>
          </button>

          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Elevated Top Header — edge-to-edge on mobile */}
        <header className="sticky top-0 lg:top-4 z-30 bg-white/95 backdrop-blur lg:mx-5 xl:mx-8 lg:rounded-2xl shadow-rupal-sm">
          <div className="h-14 lg:h-16 px-3 sm:px-5 xl:px-6 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveView('feed')}
                className="lg:hidden cursor-pointer shrink-0"
                aria-label="Go to Core Joint Feed"
              >
                <BrandMark size="sm" />
              </button>
              <h1 className="hidden lg:block font-display font-bold text-base xl:text-lg tracking-tight text-[#0B0B0B] truncate">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 xl:gap-3 shrink-0">
              <div className="relative hidden sm:block w-44 md:w-60 xl:w-72">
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
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-label={mobileSearchOpen ? 'Hide search' : 'Search Core Joint'}
                aria-expanded={mobileSearchOpen}
                className={`sm:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-rupal-xs cursor-pointer transition-colors ${
                  mobileSearchOpen || searchQuery
                    ? 'bg-[#0B0B0B] text-white'
                    : 'bg-[#F5F5F7] text-[#0B0B0B]'
                }`}
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>

              <NotificationBell
                notifications={notifications}
                onSelectNotification={handleSelectNotification}
                onMarkAllRead={handleMarkAllNotificationsRead}
              />

              <button
                type="button"
                onClick={() => handleOpenComposer(activeView === 'pitches' ? 'pitch' : 'build_log')}
                aria-label="Create new post"
                className="inline-flex items-center gap-1.5 px-2.5 min-[360px]:px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold bg-[#B3001B] text-white rounded-xl shadow-rupal-crimson hover:bg-[#900016] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">New Post</span>
                <span className="hidden min-[360px]:inline sm:hidden">Post</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#0B0B0B] shadow-rupal-xs cursor-pointer"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Expandable Mobile Search Bar */}
          {mobileSearchOpen && (
            <div className="sm:hidden px-3 pb-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search posts, pitches, people..."
                  aria-label="Search Core Joint"
                  className="w-full pl-10 pr-16 py-2 text-sm bg-[#F5F5F7] rounded-xl text-[#0B0B0B] placeholder:text-zinc-400 focus:bg-white focus:shadow-rupal-xs outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery) setSearchQuery('');
                    else setMobileSearchOpen(false);
                  }}
                  aria-label={searchQuery ? 'Clear search' : 'Close search'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 text-[11px] font-semibold text-zinc-500 hover:text-[#0B0B0B] cursor-pointer"
                >
                  {searchQuery ? 'Clear' : 'Done'}
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Main Workspace — balanced responsive gutters & safe-area bottom clearance */}
        <main className="flex-1 min-w-0 w-full max-w-[1280px] mx-auto px-3 sm:px-5 lg:px-5 xl:px-8 py-3 sm:py-6 lg:mt-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-12">
          {platformSettings.maintenanceBanner && (
            <div className="mb-4 px-4 py-3 rounded-2xl bg-[#0B0B0B] text-white text-xs font-medium shadow-rupal-sm flex items-center justify-between gap-2">
              <span>{platformSettings.maintenanceBanner}</span>
            </div>
          )}

          {activeView === 'feed' && (
            <div className="grid xl:grid-cols-12 gap-3 sm:gap-7 items-start">
              {/* Primary Community Stream */}
              <div className="xl:col-span-8 min-w-0 space-y-3 sm:space-y-5">
                {/* Inline Quick Composer for instant builder, founder & investor participation */}
                <QuickComposerCard
                  profile={resolvedProfile}
                  isSignedIn={Boolean(firebaseUser)}
                  onQuickPost={handlePublishPost}
                  onOpenFullComposer={(cat, opts) =>
                    handleOpenComposer(cat, null, { initialMediaTab: opts?.initialMediaTab ?? 'none' })
                  }
                />

                {/* Category Tabs + Role-Voice Filter Row */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center justify-start gap-0.5 sm:gap-1 p-1 sm:p-1.5 bg-white rounded-2xl shadow-rupal-sm overflow-x-auto no-scrollbar w-full sm:w-auto sm:max-w-full">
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

                {rankedFeed.length === 0 ? (
                  <div className="bg-white rounded-2xl sm:rounded-3xl shadow-rupal-sm py-14 px-4 sm:px-6 text-center space-y-3">
                    <p className="font-display font-bold text-[#0B0B0B]">
                      {feedCategory === 'web'
                        ? 'Community threads are updating automatically'
                        : 'Nothing matches this filter'}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {feedCategory === 'web'
                        ? 'Founder launches, investor discussions, and builder posts appear here automatically.'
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
                          onMessageAuthor={handleMessageFromPost}
                          onOpenProfile={handleOpenProfile}
                          onOpenDetail={handleOpenPostDetail}
                          onSharePost={(target) => {
                            recordPostInteraction(target, 2.5);
                            setShareTarget(target);
                          }}
                          members={allDiscoverableMembers}
                          externalComments={externalCommentsByPost[post.postId] || []}
                          externalCommentsLoading={Boolean(externalCommentsMeta[post.postId]?.loading)}
                          onSyncExternalComments={(target) => void loadExternalCommentsForPost(target, false)}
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
                            Showing all {rankedFeed.length} posts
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
                            <span>{isRefreshingFeed ? 'Loading...' : 'Load More'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Elevated Community Rail */}
              <aside className="hidden xl:block xl:col-span-4 space-y-5 sticky top-24">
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
                    {showAdminNav && (
                      <button
                        type="button"
                        onClick={() => setActiveView('admin')}
                        className="text-xs font-semibold text-[#B3001B] hover:underline cursor-pointer"
                      >
                        Admin
                      </button>
                    )}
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

                {activeSponsorSlot && (
                  <section className="bg-white rounded-3xl shadow-rupal-sm p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
                        Sponsored · Partner
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateView('partner')}
                        className="text-[11px] font-medium text-zinc-400 hover:text-[#B3001B] cursor-pointer"
                      >
                        Sponsor info
                      </button>
                    </div>
                    <p className="font-display font-bold text-sm text-[#0B0B0B]">
                      {activeSponsorSlot.headline}
                    </p>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {activeSponsorSlot.description}
                    </p>
                    <a
                      href={activeSponsorSlot.ctaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B3001B] hover:underline pt-1"
                    >
                      <span>{activeSponsorSlot.ctaLabel} — {activeSponsorSlot.sponsorName}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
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
              currentUserId={resolvedProfile.userId}
              currentUserRole={resolvedProfile.role}
              searchQuery={searchQuery}
              onNewPitch={() => handleOpenComposer('pitch')}
              onToggleLike={handleToggleLike}
              onToggleBookmark={handleToggleBookmark}
              onAddComment={handleAddComment}
              onExpandComments={handleExpandComments}
              onCollapseComments={handleCollapseComments}
              onRoastPitch={(target) => setRoastTarget(target)}
              onOpenProfile={handleOpenProfile}
              onOpenDetail={handleOpenPostDetail}
              externalCommentsByPost={externalCommentsByPost}
              externalCommentsLoadingMap={Object.fromEntries(
                Object.entries(externalCommentsMeta).map(([id, meta]) => [id, meta.loading]),
              )}
              onSyncExternalComments={(target) => void loadExternalCommentsForPost(target, false)}
            />
          )}

          {activeView === 'messages' && (
            <MessagesView
              currentUser={resolvedProfile}
              members={visibleMembers}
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
              members={visibleMembers}
              connections={connections}
              currentUserId={resolvedProfile.userId}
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

          {activeView === 'analytics' && showAdminNav && (
            <AnalyticsView
              posts={allPosts}
              members={visibleMembers}
              connections={connections}
              aiHistory={aiHistory}
              commentsByPost={commentsByPost}
              currentUserId={resolvedProfile.userId}
              isSignedIn={Boolean(firebaseUser)}
              onRoastPitch={(target) => setRoastTarget(target)}
              onOpenAuth={handleOpenAuthPage}
              onOpenFeed={() => navigateView('feed')}
              onOpenProfile={handleOpenProfile}
            />
          )}

          {activeView === 'connections' && (
            <ConnectionsView
              profile={resolvedProfile}
              connections={connections}
              bookmarkedPosts={bookmarkedPosts}
              discoverMembers={visibleMembers}
              isSignedIn={Boolean(firebaseUser)}
              onSaveProfile={handleSaveProfile}
              onSendConnection={handleSendConnection}
              onRespondConnection={handleRespondConnection}
              onRemoveConnection={handleRemoveConnection}
              onMessageUserId={handleMessageUserId}
              onOpenPitch={() => navigateView('pitches')}
              onSignIn={handleOpenAuthPage}
              onOpenProfile={handleOpenProfile}
            />
          )}

          {activeView === 'profile' && (
            <ProfileView
              member={viewedProfileMember}
              currentUser={resolvedProfile}
              allPosts={allPosts}
              connections={connections}
              likedIds={effectiveLikedIds}
              bookmarkedIds={bookmarkedIds}
              commentsByPost={commentsByPost}
              isSignedIn={Boolean(firebaseUser)}
              onBack={() => navigateView(previousView === 'profile' ? 'feed' : previousView)}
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
              onOpenSettings={() => navigateView('settings')}
              onSignOut={handleSignOut}
              onMessageMember={handleStartConversation}
              onOpenDetail={handleOpenPostDetail}
              externalCommentsByPost={externalCommentsByPost}
              externalCommentsLoadingMap={Object.fromEntries(
                Object.entries(externalCommentsMeta).map(([id, meta]) => [id, meta.loading]),
              )}
              onSyncExternalComments={(target) => void loadExternalCommentsForPost(target, false)}
            />
          )}

          {activeView === 'post-detail' && selectedDetailPost && (
            <PostDetailView
              post={selectedDetailPost}
              allPosts={allPosts}
              comments={commentsByPost[selectedDetailPost.postId] || []}
              isLiked={effectiveLikedIds.includes(selectedDetailPost.postId)}
              isBacked={reactions.backedIds.includes(selectedDetailPost.postId)}
              isCollabing={reactions.collabIds.includes(selectedDetailPost.postId)}
              isBookmarked={bookmarkedIds.includes(selectedDetailPost.postId)}
              currentUserId={resolvedProfile.userId}
              currentUserRole={resolvedProfile.role}
              connectionStatus={
                getConnectionStateForMember(
                  connections,
                  resolvedProfile.userId,
                  selectedDetailPost.authorId,
                ).status
              }
              resolvedMediaBlobUrl={postMediaMap[selectedDetailPost.postId]}
              externalComments={externalCommentsByPost[selectedDetailPost.postId] || []}
              externalCommentsLoading={Boolean(externalCommentsMeta[selectedDetailPost.postId]?.loading)}
              externalCommentsError={externalCommentsMeta[selectedDetailPost.postId]?.error || ''}
              onRefreshExternalComments={(target) => void loadExternalCommentsForPost(target, false)}
              onBack={() => navigateView(previousView === 'post-detail' ? 'feed' : previousView)}
              onSelectPost={handleOpenPostDetail}
              onToggleLike={handleToggleLike}
              onToggleBack={handleToggleBack}
              onToggleCollab={handleToggleCollab}
              onToggleBookmark={handleToggleBookmark}
              onAddComment={handleAddComment}
              onRoastPitch={(target) => setRoastTarget(target)}
              onConnectAuthor={handleConnectFromPost}
              onMessageAuthor={handleMessageFromPost}
              onOpenProfile={handleOpenProfile}
              onSharePost={(target) => {
                recordPostInteraction(target, 2.5);
                setShareTarget(target);
              }}
              members={allDiscoverableMembers}
              onToast={(msg, tone) => showNotice(msg, tone === 'crimson' ? 'error' : 'default')}
            />
          )}

          {activeView === 'post-detail' && !selectedDetailPost && (
            <div className="bg-white rounded-3xl shadow-rupal-sm p-10 text-center space-y-3">
              <p className="font-display font-bold text-lg text-[#0B0B0B]">Post not found</p>
              <p className="text-sm text-zinc-500">
                This post may still be loading or may have been removed.
              </p>
              <button
                type="button"
                onClick={() => navigateView('feed')}
                className="px-5 py-2.5 rounded-xl bg-[#0B0B0B] text-white text-xs font-semibold hover:bg-[#B3001B] cursor-pointer"
              >
                Back to Feed
              </button>
            </div>
          )}

          {activeView === 'partner' && (
            <MonetizationView
              currentUser={resolvedProfile}
              userEmail={firebaseUser?.email || ''}
              isSignedIn={Boolean(firebaseUser)}
              onSubmitInquiry={handleSubmitPartnerInquiry}
              onOpenAuth={handleOpenAuthPage}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              profile={resolvedProfile}
              userEmail={firebaseUser?.email || ''}
              isEmailVerified={Boolean(firebaseUser?.emailVerified)}
              isAdmin={isAdmin}
              theme={theme}
              interests={onboardingInterests}
              notifPrefs={notifPrefs}
              onToggleTheme={handleToggleTheme}
              onSaveProfile={async (patch) => {
                const { avatarBlobDataUrl, coverBlobDataUrl, ...fields } = patch;
                const nextAvatar =
                  avatarBlobDataUrl === null
                    ? ''
                    : avatarBlobDataUrl
                      ? avatarBlobDataUrl
                      : resolvedProfile.avatarUrl;
                const nextCover =
                  coverBlobDataUrl === null
                    ? ''
                    : coverBlobDataUrl
                      ? coverBlobDataUrl
                      : resolvedProfile.coverUrl || '';
                const updated: MemberProfile = {
                  ...resolvedProfile,
                  ...fields,
                  avatarUrl: nextAvatar,
                  coverUrl: nextCover,
                  hasCustomAvatar:
                    avatarBlobDataUrl === null
                      ? false
                      : avatarBlobDataUrl
                        ? true
                        : resolvedProfile.hasCustomAvatar,
                  hasCustomCover:
                    coverBlobDataUrl === null
                      ? false
                      : coverBlobDataUrl
                        ? true
                        : resolvedProfile.hasCustomCover,
                  updatedAtMs: Date.now(),
                };
                await handleSaveProfile(
                  updated,
                  avatarBlobDataUrl !== undefined || coverBlobDataUrl !== undefined
                    ? { avatarBlobDataUrl, coverBlobDataUrl }
                    : undefined,
                );
              }}
              onUpdateNotifPrefs={handleUpdateNotifPrefs}
              onUpdateInterests={handleUpdateInterests}
              onResetFeedSignals={handleResetFeedSignals}
              onResetPassword={handleResetPassword}
              onSignOut={handleSignOut}
              onOpenAdmin={() => navigateView('admin')}
              onOpenPartner={() => navigateView('partner')}
            />
          )}

          {activeView === 'admin' && (
            <AdminView
              isAdmin={isAdmin}
              adminEmail={firebaseUser?.email || ''}
              members={allDiscoverableMembers}
              posts={rawAllPosts}
              settings={platformSettings}
              ecosystem={ecosystem}
              sponsorSlots={sponsorSlots}
              partnerInquiries={partnerInquiries}
              auditLogs={adminAuditLogs}
              onSaveSettings={handleAdminSaveSettings}
              onSaveSponsor={handleAdminSaveSponsor}
              onDeleteSponsor={handleAdminDeleteSponsor}
              onUpdateInquiryStatus={handleAdminUpdateInquiryStatus}
              onUpdatePostFlags={handleAdminUpdatePostFlags}
              onDeletePost={handleAdminDeletePost}
              onUpdateMemberFlags={handleAdminUpdateMemberFlags}
              onSyncWebNow={handleManualFeedRefresh}
              onOpenPostDetail={handleOpenPostDetail}
              onOpenProfile={handleOpenProfile}
              onOpenAuth={handleOpenAuthPage}
              analyticsPanel={
                <AnalyticsView
                  posts={allPosts}
                  members={visibleMembers}
                  connections={connections}
                  aiHistory={aiHistory}
                  commentsByPost={commentsByPost}
                  currentUserId={resolvedProfile.userId}
                  isSignedIn={Boolean(firebaseUser)}
                  onRoastPitch={(target) => setRoastTarget(target)}
                  onOpenAuth={handleOpenAuthPage}
                  onOpenFeed={() => navigateView('feed')}
                  onOpenProfile={handleOpenProfile}
                />
              }
            />
          )}
        </main>

        {/* Quiet Borderless Footer */}
        <footer className="hidden lg:flex flex-wrap items-center justify-between gap-2 px-5 xl:px-8 py-6 text-xs text-zinc-500">
          <span>Core Joint · Built and developed by Rupal Technologies Limited</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigateView('partner')}
              className="hover:text-[#B3001B] transition-colors cursor-pointer"
            >
              Partner & Pro
            </button>
            <span>Investors · Startup Founders · Tech Beginners</span>
          </div>
        </footer>
      </div>

      {/* Streamlined 4-Tab Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-[calc(3.75rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-[#0B0B0B] text-white shadow-rupal-dark grid grid-cols-4"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'profile') {
                  handleOpenProfile(resolvedProfile.userId);
                } else {
                  navigateView(item.id);
                }
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer px-1 transition-colors ${
                isActive ? 'text-[#FF6B7F]' : 'text-zinc-400'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                {item.id === 'messages' && unreadMessagesCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B3001B] text-[9px] font-extrabold text-white flex items-center justify-center"
                    aria-label={`${unreadMessagesCount} unread messages`}
                  >
                    {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                  </span>
                )}
                {item.id === 'connections' && stats.pendingIncoming > 0 && (
                  <span
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#B3001B]"
                    aria-label={`${stats.pendingIncoming} pending requests`}
                  />
                )}
              </span>
              <span className="truncate">{item.shortLabel || item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="More navigation"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-[#0B0B0B] text-white shadow-rupal-dark p-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <BrandMark inverted showSubline size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-xl bg-white/10 text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                {([
                  ['pitches', 'Pitches & Joints', Rocket],
                  ['people', 'People Directory', Users],
                  ['ai-lab', 'AI Lab', Sparkles],
                  ['settings', 'Settings', Settings],
                  ['partner', 'Partner & Pro', Handshake],
                ] as Array<[AppView, string, typeof Home]>).map(([id, label, Icon]) => {
                  const active = activeView === id;
                  return (
                    <button
                      key={`drawer_${id}`}
                      type="button"
                      onClick={() => {
                        navigateView(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium cursor-pointer transition-all ${
                        active ? 'bg-[#B3001B] text-white' : 'text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
                {showAdminNav && (
                  <button
                    type="button"
                    onClick={() => {
                      navigateView('admin');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium cursor-pointer transition-all ${
                      activeView === 'admin' ? 'bg-[#B3001B] text-white' : 'text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Admin Dashboard</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5 pt-5">
              <PWAInstallButton variant="sidebar" />
            </div>
          </aside>
        </div>
      )}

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

      <SharePostModal
        post={shareTarget}
        onClose={() => setShareTarget(null)}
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
