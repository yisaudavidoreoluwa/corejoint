import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { makeConnectionId, makeConversationId, makeSafeId } from '../utils/platformLogic';
import type {
  AdminAuditLog,
  AiLabMode,
  AiLabRecord,
  ChatConversation,
  ChatMessage,
  ConnectionRecord,
  FeedPost,
  FileAttachmentPayload,
  FundingStage,
  InquiryStatus,
  MediaType,
  MemberProfile,
  PartnerInquiry,
  PartnerPlan,
  PlatformSettings,
  PostCategory,
  PostComment,
  SponsorSlot,
  SponsorTier,
  UserRole,
} from '../types/platform';
import { DEFAULT_PLATFORM_SETTINGS, isSafeHttpsUrl } from '../utils/platformLogic';

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function reportSnapshotError(
  error: unknown,
  op: OperationType,
  path: string,
  onError?: (err: Error) => void,
) {
  try {
    handleFirestoreError(error, op, path);
  } catch (structuredErr) {
    if (onError) {
      onError(structuredErr instanceof Error ? structuredErr : new Error(String(error)));
    }
  }
}

function mapDocToProfile(d: Record<string, unknown>): MemberProfile {
  return {
    userId: String(d.userId || ''),
    visibility: 'public',
    displayName: String(d.displayName || 'Core Joint Builder'),
    handle: String(d.handle || 'builder'),
    role: (d.role as UserRole) || 'founder',
    headline: String(d.headline || ''),
    bio: String(d.bio || ''),
    focus: String(d.focus || ''),
    seeking: String(d.seeking || ''),
    offering: String(d.offering || ''),
    location: String(d.location || ''),
    avatarUrl: String(d.avatarUrl || ''),
    coverUrl: String(d.coverUrl || ''),
    hasCustomAvatar: Boolean(d.hasCustomAvatar),
    hasCustomCover: Boolean(d.hasCustomCover),
    isVerifiedMember: Boolean(d.isVerifiedMember),
    isSuspended: Boolean(d.isSuspended),
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

function mapDocToPost(d: Record<string, unknown>): FeedPost {
  return {
    postId: String(d.postId || ''),
    visibility: 'public',
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || 'Core Joint Member'),
    authorRole: (d.authorRole as UserRole) || 'founder',
    authorHeadline: String(d.authorHeadline || ''),
    authorAvatarUrl: String(d.authorAvatarUrl || ''),
    category: (d.category as PostCategory) || 'build_log',
    title: String(d.title || ''),
    body: String(d.body || ''),
    codeSnippet: String(d.codeSnippet || ''),
    tags: Array.isArray(d.tags) ? (d.tags as string[]) : [],
    stage: (d.stage as FundingStage) || '',
    fundingTarget: String(d.fundingTarget || ''),
    traction: String(d.traction || ''),
    imageUrl: String(d.imageUrl || ''),
    mediaUrl: String(d.mediaUrl || d.imageUrl || ''),
    mediaType: (d.mediaType as MediaType) || (d.imageUrl ? 'image' : ''),
    hasMediaBlob: Boolean(d.hasMediaBlob),
    hasAttachment: Boolean(d.hasAttachment),
    attachmentName: String(d.attachmentName || ''),
    attachmentMimeType: String(d.attachmentMimeType || ''),
    attachmentSizeBytes: Number(d.attachmentSizeBytes) || 0,
    isFeatured: Boolean(d.isFeatured),
    isHidden: Boolean(d.isHidden),
    likesCount: Number(d.likesCount) || 0,
    commentsCount: Number(d.commentsCount) || 0,
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
    source: 'cloud',
  };
}

function mapDocToConversation(d: Record<string, unknown>): ChatConversation {
  return {
    conversationId: String(d.conversationId || ''),
    participantIds: Array.isArray(d.participantIds) ? (d.participantIds as string[]) : [],
    participantAId: String(d.participantAId || ''),
    participantBId: String(d.participantBId || ''),
    participantAName: String(d.participantAName || 'Core Joint Member'),
    participantARole: (d.participantARole as UserRole) || 'founder',
    participantAAvatarUrl: String(d.participantAAvatarUrl || ''),
    participantBName: String(d.participantBName || 'Core Joint Member'),
    participantBRole: (d.participantBRole as UserRole) || 'founder',
    participantBAvatarUrl: String(d.participantBAvatarUrl || ''),
    lastMessageText: String(d.lastMessageText || ''),
    lastMessageSenderId: String(d.lastMessageSenderId || ''),
    lastMessageAtMs: toMs(d.lastMessageAt),
    unreadForA: Math.max(0, Number(d.unreadForA) || 0),
    unreadForB: Math.max(0, Number(d.unreadForB) || 0),
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

function mapDocToChatMessage(d: Record<string, unknown>, fallbackId = ''): ChatMessage {
  const mt = d.mediaType === 'image' ? 'image' : d.mediaType === 'file' ? 'file' : '';
  return {
    messageId: String(d.messageId || fallbackId),
    conversationId: String(d.conversationId || ''),
    senderId: String(d.senderId || ''),
    senderName: String(d.senderName || 'Core Joint Member'),
    senderRole: (d.senderRole as UserRole) || 'founder',
    body: String(d.body || ''),
    mediaUrl: String(d.mediaUrl || ''),
    mediaType: mt,
    attachmentId: String(d.attachmentId || ''),
    attachmentName: String(d.attachmentName || ''),
    attachmentMimeType: String(d.attachmentMimeType || ''),
    attachmentSizeBytes: Number(d.attachmentSizeBytes) || 0,
    createdAtMs: toMs(d.createdAt),
  };
}

function mapDocToConnection(d: Record<string, unknown>): ConnectionRecord {
  return {
    connectionId: String(d.connectionId || ''),
    fromUserId: String(d.fromUserId || ''),
    toUserId: String(d.toUserId || ''),
    fromName: String(d.fromName || ''),
    fromRole: (d.fromRole as UserRole) || 'founder',
    toName: String(d.toName || ''),
    toRole: (d.toRole as UserRole) || 'founder',
    note: String(d.note || ''),
    status: (d.status as ConnectionRecord['status']) || 'pending',
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

export async function ensureUserProfileAndAccount(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  preferredRole?: UserRole;
}): Promise<{ profile: MemberProfile; bookmarkedPostIds: string[]; isNewUser: boolean }> {
  const profilePath = `profiles/${params.uid}`;
  const privatePath = `users/${params.uid}/private/account`;

  try {
    const profileRef = doc(db, 'profiles', params.uid);
    const privateRef = doc(db, 'users', params.uid, 'private', 'account');
    const [profileSnap, privateSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(privateRef),
    ]);

    let profile: MemberProfile;
    let isNewUser = false;
    if (profileSnap.exists()) {
      profile = mapDocToProfile(profileSnap.data());
    } else {
      isNewUser = true;
      const role: UserRole = params.preferredRole || 'founder';
      const defaultHeadline =
        role === 'investor'
          ? 'Investor on Core Joint'
          : role === 'beginner'
            ? 'Learning & building on Core Joint'
            : 'Building on Core Joint';
      const rawName = (params.displayName || '').trim().slice(0, 80);
      const safeName = rawName.length >= 2 ? rawName : 'Core Joint Builder';
      const rawHandle = safeName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18) || 'builder';
      const handle = `${rawHandle}_${params.uid.slice(0, 4).replace(/[^a-zA-Z0-9]/g, 'x')}`;
      await setDoc(profileRef, {
        userId: params.uid,
        visibility: 'public',
        displayName: safeName,
        handle,
        role,
        headline: defaultHeadline,
        bio: '',
        focus: 'Technology & Startups',
        seeking:
          role === 'investor'
            ? 'High-conviction early founders'
            : role === 'beginner'
              ? 'Mentors, code feedback, and teammates'
              : 'Co-builders, mentors, and feedback',
        offering:
          role === 'investor'
            ? 'First checks and diligence feedback'
            : 'Product curiosity and testing',
        location: 'Global',
        avatarUrl: (params.photoURL || '').slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const now = Date.now();
      profile = {
        userId: params.uid,
        visibility: 'public',
        displayName: safeName,
        handle,
        role,
        headline: defaultHeadline,
        bio: '',
        focus: 'Technology & Startups',
        seeking:
          role === 'investor'
            ? 'High-conviction early founders'
            : role === 'beginner'
              ? 'Mentors, code feedback, and teammates'
              : 'Co-builders, mentors, and feedback',
        offering:
          role === 'investor'
            ? 'First checks and diligence feedback'
            : 'Product curiosity and testing',
        location: 'Global',
        avatarUrl: (params.photoURL || '').slice(0, 400),
        createdAtMs: now,
        updatedAtMs: now,
      };
    }

    let bookmarkedPostIds: string[] = [];
    if (privateSnap.exists()) {
      const pd = privateSnap.data();
      bookmarkedPostIds = Array.isArray(pd.bookmarkedPostIds) ? pd.bookmarkedPostIds : [];
    } else {
      await setDoc(privateRef, {
        userId: params.uid,
        email: (params.email || '').slice(0, 200),
        bookmarkedPostIds: [],
        updatedAt: serverTimestamp(),
      });
    }

    return { profile, bookmarkedPostIds, isNewUser };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} | ${privatePath}`);
  }
}

export async function updateCloudProfile(
  profile: MemberProfile,
  options?: {
    avatarBlobDataUrl?: string | null;
    coverBlobDataUrl?: string | null;
  },
): Promise<void> {
  const path = `profiles/${profile.userId}`;
  const safeAvatarUrl = isSafeHttpsUrl(profile.avatarUrl) ? profile.avatarUrl.trim().slice(0, 400) : '';
  const safeCoverUrl = isSafeHttpsUrl(profile.coverUrl) ? profile.coverUrl!.trim().slice(0, 500) : '';
  const nextHasCustomAvatar =
    options?.avatarBlobDataUrl === null
      ? false
      : options?.avatarBlobDataUrl
        ? true
        : Boolean(profile.hasCustomAvatar);
  const nextHasCustomCover =
    options?.coverBlobDataUrl === null
      ? false
      : options?.coverBlobDataUrl
        ? true
        : Boolean(profile.hasCustomCover);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'profiles', profile.userId), {
      displayName: profile.displayName.trim().slice(0, 80),
      handle: profile.handle.trim().slice(0, 40),
      role: profile.role,
      headline: profile.headline.trim().slice(0, 140),
      bio: profile.bio.trim().slice(0, 600),
      focus: profile.focus.trim().slice(0, 100),
      seeking: profile.seeking.trim().slice(0, 160),
      offering: profile.offering.trim().slice(0, 160),
      location: profile.location.trim().slice(0, 80),
      avatarUrl: safeAvatarUrl,
      coverUrl: safeCoverUrl,
      hasCustomAvatar: nextHasCustomAvatar,
      hasCustomCover: nextHasCustomCover,
      updatedAt: serverTimestamp(),
    });

    if (options?.avatarBlobDataUrl) {
      const mediaId = `${profile.userId}_avatar`;
      batch.set(doc(db, 'profileMedia', mediaId), {
        mediaId,
        userId: profile.userId,
        kind: 'avatar',
        visibility: 'public',
        mimeType: 'image/jpeg',
        dataUrl: options.avatarBlobDataUrl,
        updatedAt: serverTimestamp(),
      });
    } else if (options?.avatarBlobDataUrl === null) {
      batch.delete(doc(db, 'profileMedia', `${profile.userId}_avatar`));
    }

    if (options?.coverBlobDataUrl) {
      const mediaId = `${profile.userId}_cover`;
      batch.set(doc(db, 'profileMedia', mediaId), {
        mediaId,
        userId: profile.userId,
        kind: 'cover',
        visibility: 'public',
        mimeType: 'image/jpeg',
        dataUrl: options.coverBlobDataUrl,
        updatedAt: serverTimestamp(),
      });
    } else if (options?.coverBlobDataUrl === null) {
      batch.delete(doc(db, 'profileMedia', `${profile.userId}_cover`));
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchProfileMediaByUserIds(
  userIds: string[],
): Promise<Record<string, { avatar?: string; cover?: string }>> {
  const unique = Array.from(new Set(userIds.filter((id) => id && !id.startsWith('seed_')))).slice(0, 30);
  if (unique.length === 0) return {};
  try {
    const q = query(
      collection(db, 'profileMedia'),
      where('visibility', '==', 'public'),
      where('userId', 'in', unique),
      limit(60),
    );
    const snap = await getDocs(q);
    const out: Record<string, { avatar?: string; cover?: string }> = {};
    for (const dSnap of snap.docs) {
      const d = dSnap.data();
      const uid = String(d.userId || '');
      const kind = d.kind === 'cover' ? 'cover' : 'avatar';
      const dataUrl = String(d.dataUrl || '');
      if (!uid || !dataUrl) continue;
      if (!out[uid]) out[uid] = {};
      out[uid][kind] = dataUrl;
    }
    return out;
  } catch {
    return {};
  }
}

export async function saveBookmarksCloud(uid: string, email: string, bookmarkedPostIds: string[]) {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      email: (email || '').slice(0, 200),
      bookmarkedPostIds: bookmarkedPostIds.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudPosts(): Promise<FeedPost[]> {
  const path = 'posts';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapDocToPost(docSnap.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudMembers(): Promise<MemberProfile[]> {
  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        userId: d.userId,
        visibility: 'public' as const,
        displayName: d.displayName,
        handle: d.handle,
        role: d.role as UserRole,
        headline: d.headline,
        bio: d.bio,
        focus: d.focus,
        seeking: d.seeking,
        offering: d.offering,
        location: d.location,
        avatarUrl: d.avatarUrl,
        createdAtMs: toMs(d.createdAt),
        updatedAtMs: toMs(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudPost(
  author: MemberProfile,
  payload: {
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
    mediaBlobDataUrl?: string;
    mediaBlobMimeType?: 'image/jpeg' | 'image/webp' | 'image/png';
    attachment?: FileAttachmentPayload | null;
  },
): Promise<FeedPost> {
  const postId = makeSafeId('post');
  const path = `posts/${postId}`;
  const hasBlob = Boolean(payload.mediaBlobDataUrl && payload.mediaBlobMimeType);
  const rawMediaCandidate = (payload.mediaUrl || payload.imageUrl || '').trim().slice(0, 500);
  const safeMediaUrl = hasBlob
    ? ''
    : isSafeHttpsUrl(rawMediaCandidate)
      ? rawMediaCandidate
      : '';
  const safeMediaType: MediaType = hasBlob
    ? 'image'
    : payload.mediaType || (safeMediaUrl ? 'image' : '');
  const safeImageUrl = safeMediaType === 'image' && !hasBlob ? safeMediaUrl : '';
  const safeAuthorAvatarUrl = isSafeHttpsUrl(author.avatarUrl) ? author.avatarUrl.slice(0, 400) : '';
  const att = payload.attachment && !payload.attachment.isLocalOnly ? payload.attachment : null;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', postId), {
      postId,
      visibility: 'public',
      authorId: author.userId,
      authorName: author.displayName.slice(0, 80),
      authorRole: author.role,
      authorHeadline: author.headline.slice(0, 140),
      authorAvatarUrl: safeAuthorAvatarUrl,
      category: payload.category,
      title: payload.title.trim().slice(0, 140),
      body: payload.body.trim().slice(0, 3000),
      codeSnippet: payload.codeSnippet.trim().slice(0, 1200),
      tags: payload.tags.slice(0, 5),
      stage: payload.stage,
      fundingTarget: payload.fundingTarget.trim().slice(0, 40),
      traction: payload.traction.trim().slice(0, 120),
      imageUrl: safeImageUrl,
      mediaUrl: safeMediaUrl,
      mediaType: safeMediaType,
      hasMediaBlob: hasBlob,
      hasAttachment: Boolean(att),
      attachmentName: att ? att.fileName.slice(0, 160) : '',
      attachmentMimeType: att ? att.mimeType : '',
      attachmentSizeBytes: att ? Math.floor(att.sizeBytes) : 0,
      isFeatured: false,
      isHidden: false,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (hasBlob && payload.mediaBlobDataUrl && payload.mediaBlobMimeType) {
      batch.set(doc(db, 'postMedia', postId), {
        mediaId: postId,
        postId,
        authorId: author.userId,
        visibility: 'public',
        mimeType: payload.mediaBlobMimeType,
        dataUrl: payload.mediaBlobDataUrl,
        createdAt: serverTimestamp(),
      });
    }

    if (att) {
      batch.set(doc(db, 'postAttachments', postId), {
        attachmentId: postId,
        postId,
        authorId: author.userId,
        visibility: 'public',
        fileName: att.fileName.slice(0, 160),
        mimeType: att.mimeType,
        sizeBytes: Math.floor(att.sizeBytes),
        dataUrl: att.dataUrl,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const now = Date.now();
    return {
      postId,
      visibility: 'public',
      authorId: author.userId,
      authorName: author.displayName,
      authorRole: author.role,
      authorHeadline: author.headline,
      authorAvatarUrl: author.avatarUrl,
      category: payload.category,
      title: payload.title.trim(),
      body: payload.body.trim(),
      codeSnippet: payload.codeSnippet.trim(),
      tags: payload.tags.slice(0, 5),
      stage: payload.stage,
      fundingTarget: payload.fundingTarget.trim(),
      traction: payload.traction.trim(),
      imageUrl: hasBlob ? payload.mediaBlobDataUrl! : safeImageUrl,
      mediaUrl: hasBlob ? payload.mediaBlobDataUrl! : safeMediaUrl,
      mediaType: safeMediaType,
      hasMediaBlob: hasBlob,
      hasAttachment: Boolean(att),
      attachmentName: att?.fileName || '',
      attachmentMimeType: att?.mimeType || '',
      attachmentSizeBytes: att?.sizeBytes || 0,
      localAttachmentUrl: att?.dataUrl,
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: now,
      updatedAtMs: now,
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchPostAttachment(
  postId: string,
): Promise<{ fileName: string; mimeType: string; sizeBytes: number; dataUrl: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'postAttachments', postId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fileName: String(d.fileName || 'document'),
      mimeType: String(d.mimeType || 'application/octet-stream'),
      sizeBytes: Number(d.sizeBytes) || 0,
      dataUrl: String(d.dataUrl || ''),
    };
  } catch {
    return null;
  }
}

export async function fetchPostMediaByIds(
  postIds: string[],
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(postIds.filter(Boolean))).slice(0, 30);
  if (unique.length === 0) return {};
  const path = 'postMedia';
  try {
    const out: Record<string, string> = {};
    // Firestore `in` accepts up to 30 values in a single read batch
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      where('postId', 'in', unique),
      limit(30),
    );
    const snap = await getDocs(q);
    for (const dSnap of snap.docs) {
      const d = dSnap.data();
      if (typeof d.postId === 'string' && typeof d.dataUrl === 'string') {
        out[d.postId] = d.dataUrl;
      }
    }
    return out;
  } catch (error) {
    console.warn('Could not load attached post media:', error);
    return {};
  }
}

export async function toggleCloudLike(postId: string, userId: string, shouldLike: boolean): Promise<void> {
  const path = `posts/${postId}/likes/${userId}`;
  try {
    const batch = writeBatch(db);
    const postRef = doc(db, 'posts', postId);
    const likeRef = doc(db, 'posts', postId, 'likes', userId);
    if (shouldLike) {
      batch.set(likeRef, {
        userId,
        postId,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudComments(postId: string): Promise<PostComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, path),
      where('postId', '==', postId),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((dSnap) => {
        const d = dSnap.data();
        return {
          commentId: String(d.commentId || dSnap.id),
          postId: String(d.postId || postId),
          authorId: String(d.authorId || ''),
          authorName: String(d.authorName || 'Core Joint Member'),
          authorRole: (d.authorRole as UserRole) || 'founder',
          body: String(d.body || ''),
          ...(d.parentCommentId ? { parentCommentId: String(d.parentCommentId) } : {}),
          ...(d.replyToAuthorId ? { replyToAuthorId: String(d.replyToAuthorId) } : {}),
          ...(d.replyToAuthorName ? { replyToAuthorName: String(d.replyToAuthorName) } : {}),
          createdAtMs: toMs(d.createdAt),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudComment(
  postId: string,
  author: MemberProfile,
  body: string,
  replyMeta?: {
    parentCommentId?: string;
    replyToAuthorId?: string;
    replyToAuthorName?: string;
  },
): Promise<PostComment> {
  const commentId = makeSafeId('cmt');
  const path = `posts/${postId}/comments/${commentId}`;
  const cleanParentId = (replyMeta?.parentCommentId || '').trim().slice(0, 140);
  const cleanReplyAuthorId = (replyMeta?.replyToAuthorId || '').trim().slice(0, 140);
  const cleanReplyAuthorName = (replyMeta?.replyToAuthorName || '').trim().slice(0, 80);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', postId, 'comments', commentId), {
      commentId,
      postId,
      authorId: author.userId,
      authorName: author.displayName.slice(0, 80),
      authorRole: author.role,
      body: body.trim().slice(0, 800),
      ...(cleanParentId ? { parentCommentId: cleanParentId } : {}),
      ...(cleanReplyAuthorId ? { replyToAuthorId: cleanReplyAuthorId } : {}),
      ...(cleanReplyAuthorName ? { replyToAuthorName: cleanReplyAuthorName } : {}),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'posts', postId), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      commentId,
      postId,
      authorId: author.userId,
      authorName: author.displayName,
      authorRole: author.role,
      body: body.trim(),
      ...(cleanParentId ? { parentCommentId: cleanParentId } : {}),
      ...(cleanReplyAuthorId ? { replyToAuthorId: cleanReplyAuthorId } : {}),
      ...(cleanReplyAuthorName ? { replyToAuthorName: cleanReplyAuthorName } : {}),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudConnections(uid: string): Promise<ConnectionRecord[]> {
  const path = 'connections';
  try {
    const outQ = query(collection(db, path), where('fromUserId', '==', uid), limit(50));
    const inQ = query(collection(db, path), where('toUserId', '==', uid), limit(50));
    const [outSnap, inSnap] = await Promise.all([getDocs(outQ), getDocs(inQ)]);
    const map = new Map<string, ConnectionRecord>();
    for (const snap of [outSnap, inSnap]) {
      for (const dSnap of snap.docs) {
        const d = dSnap.data();
        map.set(d.connectionId, {
          connectionId: d.connectionId,
          fromUserId: d.fromUserId,
          toUserId: d.toUserId,
          fromName: d.fromName,
          fromRole: d.fromRole as UserRole,
          toName: d.toName,
          toRole: d.toRole as UserRole,
          note: d.note,
          status: d.status,
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudConnection(
  from: MemberProfile,
  to: MemberProfile,
  note: string,
): Promise<ConnectionRecord> {
  const connectionId = makeConnectionId(from.userId, to.userId);
  const path = `connections/${connectionId}`;
  try {
    await setDoc(doc(db, 'connections', connectionId), {
      connectionId,
      fromUserId: from.userId,
      toUserId: to.userId,
      fromName: from.displayName.slice(0, 80),
      fromRole: from.role,
      toName: to.displayName.slice(0, 80),
      toRole: to.role,
      note: note.trim().slice(0, 300),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      connectionId,
      fromUserId: from.userId,
      toUserId: to.userId,
      fromName: from.displayName,
      fromRole: from.role,
      toName: to.displayName,
      toRole: to.role,
      note: note.trim(),
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondCloudConnection(
  connectionId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  const path = `connections/${connectionId}`;
  try {
    await updateDoc(doc(db, 'connections', connectionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudConnection(connectionId: string): Promise<void> {
  const path = `connections/${connectionId}`;
  try {
    await deleteDoc(doc(db, 'connections', connectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudAiOutputs(uid: string): Promise<AiLabRecord[]> {
  const path = 'aiOutputs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((dSnap) => {
        const d = dSnap.data();
        return {
          outputId: d.outputId,
          ownerId: d.ownerId,
          mode: d.mode as AiLabMode,
          title: d.title,
          promptSummary: d.promptSummary,
          resultSummary: d.resultSummary,
          createdAtMs: toMs(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudAiOutput(params: {
  uid: string;
  mode: AiLabMode;
  title: string;
  promptSummary: string;
  resultSummary: string;
}): Promise<AiLabRecord> {
  const outputId = makeSafeId('ai');
  const path = `aiOutputs/${outputId}`;
  try {
    await setDoc(doc(db, 'aiOutputs', outputId), {
      outputId,
      ownerId: params.uid,
      mode: params.mode,
      title: params.title.trim().slice(0, 140),
      promptSummary: params.promptSummary.trim().slice(0, 500),
      resultSummary: params.resultSummary.trim().slice(0, 2500),
      createdAt: serverTimestamp(),
    });
    return {
      outputId,
      ownerId: params.uid,
      mode: params.mode,
      title: params.title.trim().slice(0, 140),
      promptSummary: params.promptSummary.trim().slice(0, 500),
      resultSummary: params.resultSummary.trim().slice(0, 2500),
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudAiOutput(outputId: string): Promise<void> {
  const path = `aiOutputs/${outputId}`;
  try {
    await deleteDoc(doc(db, 'aiOutputs', outputId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* -------------------------------------------------------------------------- */
/* Real-time Firestore onSnapshot subscriptions (rule-compliant & bounded)    */
/* -------------------------------------------------------------------------- */

export function subscribeCloudPosts(
  onUpdate: (posts: FeedPost[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'posts';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((docSnap) => mapDocToPost(docSnap.data()))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(items);
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeCloudMembers(
  onUpdate: (members: MemberProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'profiles';
  const q = query(collection(db, path), where('visibility', '==', 'public'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((docSnap) => mapDocToProfile(docSnap.data())));
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeOwnProfile(
  uid: string,
  onUpdate: (profile: MemberProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `profiles/${uid}`;
  return onSnapshot(
    doc(db, 'profiles', uid),
    (snap) => {
      onUpdate(snap.exists() ? mapDocToProfile(snap.data()) : null);
    },
    (error) => reportSnapshotError(error, OperationType.GET, path, onError),
  );
}

export function subscribePrivateAccount(
  uid: string,
  onUpdate: (bookmarkedPostIds: string[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `users/${uid}/private/account`;
  return onSnapshot(
    doc(db, 'users', uid, 'private', 'account'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate([]);
        return;
      }
      const d = snap.data();
      onUpdate(Array.isArray(d.bookmarkedPostIds) ? (d.bookmarkedPostIds as string[]) : []);
    },
    (error) => reportSnapshotError(error, OperationType.GET, path, onError),
  );
}

export function subscribePostComments(
  postId: string,
  onUpdate: (comments: PostComment[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `posts/${postId}/comments`;
  const q = query(collection(db, path), where('postId', '==', postId), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            commentId: String(d.commentId || dSnap.id),
            postId: String(d.postId || postId),
            authorId: String(d.authorId || ''),
            authorName: String(d.authorName || 'Core Joint Member'),
            authorRole: (d.authorRole as UserRole) || 'founder',
            body: String(d.body || ''),
            ...(d.parentCommentId ? { parentCommentId: String(d.parentCommentId) } : {}),
            ...(d.replyToAuthorId ? { replyToAuthorId: String(d.replyToAuthorId) } : {}),
            ...(d.replyToAuthorName ? { replyToAuthorName: String(d.replyToAuthorName) } : {}),
            createdAtMs: toMs(d.createdAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onUpdate(items);
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export function subscribeUserLikeForPost(
  postId: string,
  uid: string,
  onUpdate: (liked: boolean) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `posts/${postId}/likes/${uid}`;
  return onSnapshot(
    doc(db, 'posts', postId, 'likes', uid),
    (snap) => {
      onUpdate(snap.exists());
    },
    (error) => reportSnapshotError(error, OperationType.GET, path, onError),
  );
}

export function subscribeUserConnections(
  uid: string,
  onUpdate: (connections: ConnectionRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'connections';
  const outgoing = new Map<string, ConnectionRecord>();
  const incoming = new Map<string, ConnectionRecord>();

  const emitMerged = () => {
    const merged = new Map<string, ConnectionRecord>();
    for (const [id, rec] of outgoing) merged.set(id, rec);
    for (const [id, rec] of incoming) merged.set(id, rec);
    onUpdate(Array.from(merged.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const outQ = query(collection(db, path), where('fromUserId', '==', uid), limit(50));
  const inQ = query(collection(db, path), where('toUserId', '==', uid), limit(50));

  const unsubOut = onSnapshot(
    outQ,
    (snap) => {
      outgoing.clear();
      for (const dSnap of snap.docs) {
        const rec = mapDocToConnection(dSnap.data());
        if (rec.connectionId) outgoing.set(rec.connectionId, rec);
      }
      emitMerged();
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );

  const unsubIn = onSnapshot(
    inQ,
    (snap) => {
      incoming.clear();
      for (const dSnap of snap.docs) {
        const rec = mapDocToConnection(dSnap.data());
        if (rec.connectionId) incoming.set(rec.connectionId, rec);
      }
      emitMerged();
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );

  return () => {
    unsubOut();
    unsubIn();
  };
}

export function subscribeUserAiOutputs(
  uid: string,
  onUpdate: (records: AiLabRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'aiOutputs';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            outputId: String(d.outputId || dSnap.id),
            ownerId: String(d.ownerId || uid),
            mode: (d.mode as AiLabMode) || 'decode',
            title: String(d.title || ''),
            promptSummary: String(d.promptSummary || ''),
            resultSummary: String(d.resultSummary || ''),
            createdAtMs: toMs(d.createdAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(items);
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );
}

/* -------------------------------------------------------------------------- */
/* Real-time Direct Messaging (Firestore conversations + messages)            */
/* -------------------------------------------------------------------------- */

export async function ensureCloudConversation(
  me: MemberProfile,
  other: MemberProfile,
): Promise<ChatConversation> {
  const conversationId = makeConversationId(me.userId, other.userId);
  const path = `conversations/${conversationId}`;
  const isMeFirst = [me.userId, other.userId].sort()[0] === me.userId;
  const partA = isMeFirst ? me : other;
  const partB = isMeFirst ? other : me;

  try {
    const convRef = doc(db, 'conversations', conversationId);
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return mapDocToConversation(snap.data());
    }

    await setDoc(convRef, {
      conversationId,
      participantIds: [partA.userId, partB.userId],
      participantAId: partA.userId,
      participantBId: partB.userId,
      participantAName: partA.displayName.slice(0, 80),
      participantARole: partA.role,
      participantAAvatarUrl: partA.avatarUrl.slice(0, 400),
      participantBName: partB.displayName.slice(0, 80),
      participantBRole: partB.role,
      participantBAvatarUrl: partB.avatarUrl.slice(0, 400),
      lastMessageText: '',
      lastMessageSenderId: '',
      lastMessageAt: serverTimestamp(),
      unreadForA: 0,
      unreadForB: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserConversations(
  uid: string,
  onUpdate: (conversations: ChatConversation[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'conversations';
  const asA = new Map<string, ChatConversation>();
  const asB = new Map<string, ChatConversation>();

  const emitMerged = () => {
    const merged = new Map<string, ChatConversation>();
    for (const [id, conv] of asA) merged.set(id, conv);
    for (const [id, conv] of asB) merged.set(id, conv);
    onUpdate(Array.from(merged.values()).sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs));
  };

  const qA = query(collection(db, path), where('participantAId', '==', uid), limit(50));
  const qB = query(collection(db, path), where('participantBId', '==', uid), limit(50));

  const unsubA = onSnapshot(
    qA,
    (snap) => {
      asA.clear();
      for (const dSnap of snap.docs) {
        const conv = mapDocToConversation(dSnap.data());
        if (conv.conversationId) asA.set(conv.conversationId, conv);
      }
      emitMerged();
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );

  const unsubB = onSnapshot(
    qB,
    (snap) => {
      asB.clear();
      for (const dSnap of snap.docs) {
        const conv = mapDocToConversation(dSnap.data());
        if (conv.conversationId) asB.set(conv.conversationId, conv);
      }
      emitMerged();
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );

  return () => {
    unsubA();
    unsubB();
  };
}

export function subscribeConversationMessages(
  conversationId: string,
  onUpdate: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, path),
    where('conversationId', '==', conversationId),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((dSnap) => mapDocToChatMessage(dSnap.data(), dSnap.id))
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onUpdate(items);
    },
    (error) => reportSnapshotError(error, OperationType.LIST, path, onError),
  );
}

export async function sendCloudChatMessage(
  conversation: ChatConversation,
  sender: MemberProfile,
  body: string,
  mediaUrl: string = '',
  attachment?: FileAttachmentPayload | null,
): Promise<ChatMessage> {
  const messageId = makeSafeId('msg');
  const convId = conversation.conversationId;
  const path = `conversations/${convId}/messages/${messageId}`;
  const cleanBody = body.trim().slice(0, 1500);
  const rawMedia = mediaUrl.trim().slice(0, 500);
  const cleanMediaUrl = isSafeHttpsUrl(rawMedia) ? rawMedia : '';
  const att = attachment && !attachment.isLocalOnly ? attachment : null;
  const attachmentId = att ? makeSafeId('catt') : '';
  const mediaType: '' | 'image' | 'file' = att ? 'file' : cleanMediaUrl ? 'image' : '';
  const preview = cleanBody || (att ? `Sent file: ${att.fileName}` : 'Shared an image');
  const isSenderA = sender.userId === conversation.participantAId;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', convId, 'messages', messageId), {
      messageId,
      conversationId: convId,
      senderId: sender.userId,
      senderName: sender.displayName.slice(0, 80),
      senderRole: sender.role,
      body: cleanBody,
      mediaUrl: cleanMediaUrl,
      mediaType,
      ...(att
        ? {
            attachmentId,
            attachmentName: att.fileName.slice(0, 160),
            attachmentMimeType: att.mimeType,
            attachmentSizeBytes: Math.floor(att.sizeBytes),
          }
        : {}),
      createdAt: serverTimestamp(),
    });
    if (att) {
      batch.set(doc(db, 'chatAttachments', attachmentId), {
        attachmentId,
        conversationId: convId,
        senderId: sender.userId,
        fileName: att.fileName.slice(0, 160),
        mimeType: att.mimeType,
        sizeBytes: Math.floor(att.sizeBytes),
        dataUrl: att.dataUrl,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'conversations', convId), {
      lastMessageText: preview.slice(0, 500),
      lastMessageSenderId: sender.userId,
      lastMessageAt: serverTimestamp(),
      unreadForA: isSenderA ? 0 : increment(1),
      unreadForB: isSenderA ? increment(1) : 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      messageId,
      conversationId: convId,
      senderId: sender.userId,
      senderName: sender.displayName,
      senderRole: sender.role,
      body: cleanBody,
      mediaUrl: cleanMediaUrl,
      mediaType,
      attachmentId: att ? attachmentId : undefined,
      attachmentName: att?.fileName,
      attachmentMimeType: att?.mimeType,
      attachmentSizeBytes: att?.sizeBytes,
      localAttachmentUrl: att?.dataUrl,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchChatAttachment(
  attachmentId: string,
): Promise<{ fileName: string; mimeType: string; sizeBytes: number; dataUrl: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'chatAttachments', attachmentId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fileName: String(d.fileName || 'attachment'),
      mimeType: String(d.mimeType || 'application/octet-stream'),
      sizeBytes: Number(d.sizeBytes) || 0,
      dataUrl: String(d.dataUrl || ''),
    };
  } catch {
    return null;
  }
}

export async function markCloudConversationRead(
  conversation: ChatConversation,
  userId: string,
): Promise<void> {
  const isA = conversation.participantAId === userId;
  const currentUnread = isA ? conversation.unreadForA : conversation.unreadForB;
  if (currentUnread <= 0) return;
  const path = `conversations/${conversation.conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversation.conversationId), {
      ...(isA ? { unreadForA: 0 } : { unreadForB: 0 }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not mark conversation read:', error);
  }
}

/* -------------------------------------------------------------------------- */
/* Platform Settings (5k Auto-Sunset), Sponsors, Partner Inquiries & Admin    */
/* -------------------------------------------------------------------------- */

export function subscribePlatformSettings(
  onUpdate: (settings: PlatformSettings) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platformSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PLATFORM_SETTINGS);
        return;
      }
      const d = snap.data();
      onUpdate({
        autoSunsetThreshold: Number(d.autoSunsetThreshold) || 5000,
        curatedProfilesEnabled: d.curatedProfilesEnabled !== false,
        curatedThreadsEnabled: d.curatedThreadsEnabled !== false,
        sponsoredSlotsEnabled: d.sponsoredSlotsEnabled !== false,
        maintenanceBanner: String(d.maintenanceBanner || ''),
        updatedByEmail: String(d.updatedByEmail || ''),
        updatedAtMs: toMs(d.updatedAt),
      });
    },
    () => onUpdate(DEFAULT_PLATFORM_SETTINGS),
  );
}

export async function savePlatformSettings(
  settings: PlatformSettings,
  adminEmail: string,
): Promise<void> {
  const path = 'platformSettings/global';
  try {
    await setDoc(doc(db, 'platformSettings', 'global'), {
      autoSunsetThreshold: Math.max(100, Math.min(1000000, Math.floor(settings.autoSunsetThreshold || 5000))),
      curatedProfilesEnabled: Boolean(settings.curatedProfilesEnabled),
      curatedThreadsEnabled: Boolean(settings.curatedThreadsEnabled),
      sponsoredSlotsEnabled: Boolean(settings.sponsoredSlotsEnabled),
      maintenanceBanner: (settings.maintenanceBanner || '').trim().slice(0, 240),
      updatedByEmail: adminEmail.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminEmail, 'UPDATE_SETTINGS', 'platformSettings', 'global', `Set sunset threshold to ${settings.autoSunsetThreshold}; curated profiles=${settings.curatedProfilesEnabled}, threads=${settings.curatedThreadsEnabled}, sponsors=${settings.sponsoredSlotsEnabled}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSponsorSlots(
  onUpdate: (slots: SponsorSlot[]) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'sponsorSlots'), limit(20)),
    (snap) => {
      const list: SponsorSlot[] = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            slotId: String(d.slotId || dSnap.id),
            sponsorName: String(d.sponsorName || ''),
            headline: String(d.headline || ''),
            description: String(d.description || ''),
            ctaLabel: String(d.ctaLabel || 'Learn more'),
            ctaUrl: String(d.ctaUrl || ''),
            tier: (d.tier as SponsorTier) || 'partner',
            active: Boolean(d.active),
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(list);
    },
    () => onUpdate([]),
  );
}

export async function saveSponsorSlot(
  slot: Omit<SponsorSlot, 'slotId' | 'createdAtMs' | 'updatedAtMs'> & { slotId?: string },
  adminEmail: string,
): Promise<void> {
  const isEdit = Boolean(slot.slotId);
  const slotId = slot.slotId || makeSafeId('sponsor');
  const path = `sponsorSlots/${slotId}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'sponsorSlots', slotId), {
        sponsorName: slot.sponsorName.trim().slice(0, 80),
        headline: slot.headline.trim().slice(0, 120),
        description: slot.description.trim().slice(0, 320),
        ctaLabel: slot.ctaLabel.trim().slice(0, 40),
        ctaUrl: slot.ctaUrl.trim().slice(0, 400),
        tier: slot.tier,
        active: Boolean(slot.active),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sponsorSlots', slotId), {
        slotId,
        sponsorName: slot.sponsorName.trim().slice(0, 80),
        headline: slot.headline.trim().slice(0, 120),
        description: slot.description.trim().slice(0, 320),
        ctaLabel: slot.ctaLabel.trim().slice(0, 40),
        ctaUrl: slot.ctaUrl.trim().slice(0, 400),
        tier: slot.tier,
        active: Boolean(slot.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminAction(adminEmail, isEdit ? 'UPDATE_SPONSOR' : 'CREATE_SPONSOR', 'sponsor', slotId, `${isEdit ? 'Updated' : 'Created'} sponsor slot for ${slot.sponsorName.trim()}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSponsorSlot(slotId: string, sponsorName: string, adminEmail: string): Promise<void> {
  const path = `sponsorSlots/${slotId}`;
  try {
    await deleteDoc(doc(db, 'sponsorSlots', slotId));
    await logAdminAction(adminEmail, 'DELETE_SPONSOR', 'sponsor', slotId, `Removed sponsor slot ${sponsorName}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPartnerInquiry(
  userId: string,
  payload: {
    contactName: string;
    contactEmail: string;
    companyName: string;
    plan: PartnerPlan;
    message: string;
  },
): Promise<PartnerInquiry> {
  const inquiryId = makeSafeId('inq');
  const path = `partnerInquiries/${inquiryId}`;
  try {
    await setDoc(doc(db, 'partnerInquiries', inquiryId), {
      inquiryId,
      userId,
      contactName: payload.contactName.trim().slice(0, 80),
      contactEmail: payload.contactEmail.trim().slice(0, 200),
      companyName: payload.companyName.trim().slice(0, 120),
      plan: payload.plan,
      message: payload.message.trim().slice(0, 1000),
      status: 'new',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      inquiryId,
      userId,
      contactName: payload.contactName.trim(),
      contactEmail: payload.contactEmail.trim(),
      companyName: payload.companyName.trim(),
      plan: payload.plan,
      message: payload.message.trim(),
      status: 'new',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribePartnerInquiries(
  onUpdate: (inquiries: PartnerInquiry[]) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'partnerInquiries'), limit(50)),
    (snap) => {
      const list = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            inquiryId: String(d.inquiryId || dSnap.id),
            userId: String(d.userId || ''),
            contactName: String(d.contactName || ''),
            contactEmail: String(d.contactEmail || ''),
            companyName: String(d.companyName || ''),
            plan: (d.plan as PartnerPlan) || 'founder_studio',
            message: String(d.message || ''),
            status: (d.status as InquiryStatus) || 'new',
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    () => onUpdate([]),
  );
}

export async function updatePartnerInquiryStatus(
  inquiryId: string,
  status: InquiryStatus,
  adminEmail: string,
): Promise<void> {
  const path = `partnerInquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'partnerInquiries', inquiryId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminEmail, 'UPDATE_INQUIRY', 'inquiry', inquiryId, `Marked partner inquiry ${inquiryId} as ${status}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAdminAuditLogs(
  onUpdate: (logs: AdminAuditLog[]) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'adminAuditLogs'), limit(50)),
    (snap) => {
      const list = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          return {
            logId: String(d.logId || dSnap.id),
            adminEmail: String(d.adminEmail || ''),
            action: String(d.action || ''),
            targetType: String(d.targetType || ''),
            targetId: String(d.targetId || ''),
            summary: String(d.summary || ''),
            createdAtMs: toMs(d.createdAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    () => onUpdate([]),
  );
}

export async function logAdminAction(
  adminEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string,
): Promise<void> {
  try {
    const logId = makeSafeId('audit');
    await setDoc(doc(db, 'adminAuditLogs', logId), {
      logId,
      adminEmail: adminEmail.slice(0, 200),
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 40),
      targetId: targetId.slice(0, 160),
      summary: summary.slice(0, 320),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Do not block primary admin workflow if audit write fails
  }
}

export async function adminUpdatePostFlags(
  postId: string,
  flags: { isFeatured?: boolean; isHidden?: boolean },
  adminEmail: string,
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminEmail, 'MODERATE_POST', 'post', postId, `Updated post ${postId}: ${JSON.stringify(flags)}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeletePost(postId: string, title: string, adminEmail: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
    await logAdminAction(adminEmail, 'DELETE_POST', 'post', postId, `Deleted post "${title.slice(0, 80)}".`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateMemberFlags(
  userId: string,
  displayName: string,
  flags: { role?: UserRole; isVerifiedMember?: boolean; isSuspended?: boolean },
  adminEmail: string,
): Promise<void> {
  const path = `profiles/${userId}`;
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminEmail, 'UPDATE_MEMBER', 'profile', userId, `Updated ${displayName}: ${JSON.stringify(flags)}.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

