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
import { makeConnectionId, makeSafeId } from '../utils/platformLogic';
import type {
  AiLabMode,
  AiLabRecord,
  ConnectionRecord,
  FeedPost,
  FundingStage,
  MemberProfile,
  PostCategory,
  PostComment,
  UserRole,
} from '../types/platform';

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
    likesCount: Number(d.likesCount) || 0,
    commentsCount: Number(d.commentsCount) || 0,
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
    source: 'cloud',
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

export async function updateCloudProfile(profile: MemberProfile): Promise<void> {
  const path = `profiles/${profile.userId}`;
  try {
    await updateDoc(doc(db, 'profiles', profile.userId), {
      displayName: profile.displayName.trim().slice(0, 80),
      handle: profile.handle.trim().slice(0, 40),
      role: profile.role,
      headline: profile.headline.trim().slice(0, 140),
      bio: profile.bio.trim().slice(0, 600),
      focus: profile.focus.trim().slice(0, 100),
      seeking: profile.seeking.trim().slice(0, 160),
      offering: profile.offering.trim().slice(0, 160),
      location: profile.location.trim().slice(0, 80),
      avatarUrl: profile.avatarUrl.slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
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
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          postId: d.postId,
          visibility: 'public' as const,
          authorId: d.authorId,
          authorName: d.authorName,
          authorRole: d.authorRole as UserRole,
          authorHeadline: d.authorHeadline,
          authorAvatarUrl: d.authorAvatarUrl,
          category: d.category as PostCategory,
          title: d.title,
          body: d.body,
          codeSnippet: d.codeSnippet,
          tags: Array.isArray(d.tags) ? d.tags : [],
          stage: d.stage as FundingStage,
          fundingTarget: d.fundingTarget,
          traction: d.traction,
          imageUrl: d.imageUrl,
          likesCount: Number(d.likesCount) || 0,
          commentsCount: Number(d.commentsCount) || 0,
          createdAtMs: toMs(d.createdAt),
          updatedAtMs: toMs(d.updatedAt),
          source: 'cloud' as const,
        };
      })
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
  },
): Promise<FeedPost> {
  const postId = makeSafeId('post');
  const path = `posts/${postId}`;
  try {
    await setDoc(doc(db, 'posts', postId), {
      postId,
      visibility: 'public',
      authorId: author.userId,
      authorName: author.displayName.slice(0, 80),
      authorRole: author.role,
      authorHeadline: author.headline.slice(0, 140),
      authorAvatarUrl: author.avatarUrl.slice(0, 400),
      category: payload.category,
      title: payload.title.trim().slice(0, 140),
      body: payload.body.trim().slice(0, 3000),
      codeSnippet: payload.codeSnippet.trim().slice(0, 1200),
      tags: payload.tags.slice(0, 5),
      stage: payload.stage,
      fundingTarget: payload.fundingTarget.trim().slice(0, 40),
      traction: payload.traction.trim().slice(0, 120),
      imageUrl: payload.imageUrl.slice(0, 400),
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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
      imageUrl: payload.imageUrl,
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
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((dSnap) => {
        const d = dSnap.data();
        return {
          commentId: d.commentId,
          postId: d.postId,
          authorId: d.authorId,
          authorName: d.authorName,
          authorRole: d.authorRole as UserRole,
          body: d.body,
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
): Promise<PostComment> {
  const commentId = makeSafeId('cmt');
  const path = `posts/${postId}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', postId, 'comments', commentId), {
      commentId,
      postId,
      authorId: author.userId,
      authorName: author.displayName.slice(0, 80),
      authorRole: author.role,
      body: body.trim().slice(0, 800),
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
  const q = query(collection(db, path), where('postId', '==', postId), limit(40));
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
