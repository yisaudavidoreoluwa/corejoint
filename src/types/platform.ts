export type UserRole = 'investor' | 'founder' | 'beginner';

export type PostCategory = 'pitch' | 'build_log' | 'question' | 'thesis';

export type FundingStage = '' | 'Idea' | 'Pre-Seed' | 'Seed' | 'Series A';

export type ConnectionStatus = 'pending' | 'accepted' | 'declined';

export type AiLabMode = 'roast' | 'mashup' | 'decode';

export type AppView = 'feed' | 'pitches' | 'people' | 'ai-lab' | 'connections';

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
  createdAtMs: number;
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
  likesCount: number;
  commentsCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  source?: 'seed' | 'cloud' | 'local';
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
