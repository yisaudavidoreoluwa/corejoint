export type UserRole = 'investor' | 'founder' | 'beginner';

export type PostCategory = 'pitch' | 'build_log' | 'question' | 'thesis';

export type FundingStage = '' | 'Idea' | 'Pre-Seed' | 'Seed' | 'Series A';

export type ConnectionStatus = 'pending' | 'accepted' | 'declined';

export type AiLabMode = 'roast' | 'mashup' | 'decode';

export type AppView =
  | 'feed'
  | 'pitches'
  | 'post-detail'
  | 'messages'
  | 'people'
  | 'ai-lab'
  | 'analytics'
  | 'connections'
  | 'profile'
  | 'settings'
  | 'partner'
  | 'admin';

export type MediaType = '' | 'image' | 'video';

export interface CategoryMetric {
  category: PostCategory;
  label: string;
  posts: number;
  likes: number;
  comments: number;
  engagement: number;
  sharePct: number;
}

export interface RoleMetric {
  role: UserRole;
  label: string;
  members: number;
  posts: number;
  likesReceived: number;
  sharePct: number;
}

export interface TimelineBucket {
  dayKey: string;
  label: string;
  posts: number;
  comments: number;
  likes: number;
  totalActivity: number;
}

export interface AnalyticsSummary {
  totalPosts: number;
  totalPitches: number;
  totalLikes: number;
  totalComments: number;
  totalEngagement: number;
  avgEngagementPerPost: number;
  activeMembers: number;
  acceptedConnections: number;
  pendingIncoming: number;
  pendingOutgoing: number;
  aiOutputsCount: number;
  myPostsCount: number;
  myLikesReceived: number;
  myCommentsReceived: number;
  categories: CategoryMetric[];
  roles: RoleMetric[];
  timeline: TimelineBucket[];
  topPosts: FeedPost[];
  stageBreakdown: { stage: string; count: number; likes: number }[];
}

export interface MemberProfile {
  userId: string;
  visibility: 'public';
  displayName: string;
  handle: string;
  role: UserRole;
  headline: string;
  bio: string;
  focus: string;
  seeking: string;
  offering: string;
  location: string;
  avatarUrl: string;
  coverUrl?: string;
  hasCustomAvatar?: boolean;
  hasCustomCover?: boolean;
  isVerifiedMember?: boolean;
  isSuspended?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PostComment {
  commentId: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  parentCommentId?: string;
  replyToAuthorId?: string;
  replyToAuthorName?: string;
  createdAtMs: number;
}

export interface RecentInteractionSignal {
  postId: string;
  category: PostCategory;
  authorId: string;
  tags: string[];
  interactedAtMs: number;
  weight: number;
}

export interface FeedPost {
  postId: string;
  visibility: 'public';
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  authorHeadline: string;
  authorAvatarUrl: string;
  category: PostCategory;
  title: string;
  body: string;
  codeSnippet: string;
  tags: string[];
  stage: FundingStage;
  fundingTarget: string;
  traction: string;
  imageUrl: string;
  mediaUrl?: string;
  mediaType?: MediaType;
  hasMediaBlob?: boolean;
  hasAttachment?: boolean;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSizeBytes?: number;
  localAttachmentUrl?: string;
  isFeatured?: boolean;
  isHidden?: boolean;
  likesCount: number;
  commentsCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  source?: 'seed' | 'cloud' | 'local' | 'web';
  sourceUrl?: string;
  sourceName?: string;
  originalPoster?: string;
  discoveredAtMs?: number;
}

export interface FileAttachmentPayload {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  isLocalOnly?: boolean;
}

export interface PostMediaRecord {
  mediaId: string;
  postId: string;
  authorId: string;
  visibility: 'public';
  mimeType: string;
  dataUrl: string;
  createdAtMs: number;
}

export interface ChatConversation {
  conversationId: string;
  participantIds: string[];
  participantAId: string;
  participantBId: string;
  participantAName: string;
  participantARole: UserRole;
  participantAAvatarUrl: string;
  participantBName: string;
  participantBRole: UserRole;
  participantBAvatarUrl: string;
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageAtMs: number;
  unreadForA: number;
  unreadForB: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  mediaUrl: string;
  mediaType: '' | 'image' | 'file';
  attachmentId?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSizeBytes?: number;
  localAttachmentUrl?: string;
  createdAtMs: number;
}

export interface ExternalComment {
  commentId: string;
  authorName: string;
  body: string;
  createdAtMs: number;
  sourceName: string;
  sourceUrl: string;
  depth: number;
}

export interface ExternalCommentsResponse {
  comments: ExternalComment[];
  sourceName: string;
  syncedAtMs: number;
  supported: boolean;
  message?: string;
  error?: string;
}

export interface PlatformSettings {
  autoSunsetThreshold: number;
  curatedProfilesEnabled: boolean;
  curatedThreadsEnabled: boolean;
  sponsoredSlotsEnabled: boolean;
  maintenanceBanner: string;
  updatedByEmail?: string;
  updatedAtMs?: number;
}

export interface EcosystemPresenceState {
  realUsersCount: number;
  threshold: number;
  progressPct: number;
  sampleVisibilityRatio: number;
  sunsetComplete: boolean;
  stageLabel: string;
}

export type SponsorTier = 'partner' | 'featured' | 'pro_spotlight';

export interface SponsorSlot {
  slotId: string;
  sponsorName: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  tier: SponsorTier;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type PartnerPlan = 'founder_studio' | 'investor_syndicate' | 'ecosystem_sponsor';
export type InquiryStatus = 'new' | 'contacted' | 'active' | 'archived';

export interface PartnerInquiry {
  inquiryId: string;
  userId: string;
  contactName: string;
  contactEmail: string;
  companyName: string;
  plan: PartnerPlan;
  message: string;
  status: InquiryStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAuditLog {
  logId: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAtMs: number;
}

export interface AgentSyncStatus {
  running: boolean;
  lastRunAtMs: number | null;
  nextRunAtMs: number | null;
  intervalMinutes: number;
  totalDiscovered: number;
  lastAddedCount: number;
  lastSummary: string;
  lastError: string | null;
}

export interface AgentPostsResponse {
  posts: FeedPost[];
  status: AgentSyncStatus;
}

export interface ConnectionRecord {
  connectionId: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  fromRole: UserRole;
  toName: string;
  toRole: UserRole;
  note: string;
  status: ConnectionStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AiLabRecord {
  outputId: string;
  ownerId: string;
  mode: AiLabMode;
  title: string;
  promptSummary: string;
  resultSummary: string;
  createdAtMs: number;
}

export interface RoastResponse {
  headlineRoast: string;
  blindspot: string;
  memeTagline: string;
  glowUpPitch: string;
  investorQuestion: string;
}

export interface MashupResponse {
  startupName: string;
  elevatorPitch: string;
  targetUser: string;
  absurdMilestone: string;
  mockValuation: string;
  firstPost: string;
}

export interface DecodeResponse {
  plainEnglish: string;
  analogy: string;
  demoDayLine: string;
  rookieMistake: string;
}

export interface WingmanResponse {
  suggestion: string;
  punchyAlternative: string;
}

export type PostReactionKey = 'back' | 'collab';

export interface PostReactionState {
  backedIds: string[];
  collabIds: string[];
}

export interface OnboardingPreferences {
  completed: boolean;
  role: UserRole;
  personaLabel: string;
  interests: string[];
}

export type ThemeMode = 'light' | 'dark';

export type NotificationKind = 'connection' | 'message' | 'comment' | 'reply' | 'post' | 'reaction';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAtMs: number;
  read: boolean;
  targetView: AppView;
  postId?: string;
  userId?: string;
  conversationId?: string;
}
