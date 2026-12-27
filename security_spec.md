# Security Specification — Rupal Platform

## 1. Data Invariants
1. A public `/profiles/{userId}` document never contains email, phone, or address PII. Email lives strictly in `/users/{userId}/private/account` readable only by `userId`.
2. A `/posts/{postId}` document must have `authorId == request.auth.uid`, `visibility == 'public'`, server-stamped `createdAt == request.time`, initial `likesCount == 0`, and `commentsCount == 0` on creation.
3. A `/posts/{postId}/comments/{commentId}` document cannot exist unless parent `/posts/{postId}` exists, and creating it must atomically increment parent `commentsCount` by 1.
4. A `/posts/{postId}/likes/{userId}` document must have `userId == request.auth.uid` and can only be created or deleted atomically with a `+/- 1` update to parent `likesCount`.
5. A `/connections/{connectionId}` document is visible only to `fromUserId` or `toUserId`, cannot be self-addressed (`fromUserId != toUserId`), starts as `status == 'pending'`, and becomes immutable once status reaches `'accepted'` or `'declined'` (terminal state lock).
6. An `/aiOutputs/{outputId}` document is strictly private to `ownerId == request.auth.uid` for get, list, create, and delete.

## 2. The Dirty Dozen Malicious Payloads
1. **Identity Spoofing on Post**: `authorId: "someone-else"` while authenticated as `alice`.
2. **Shadow Field Injection on Profile**: adding `isAdmin: true` to `/profiles/alice`.
3. **PII Leak Read**: `bob` reading `/users/alice/private/account`.
4. **Blanket List Scrape**: listing `/connections` without `where('fromUserId', '==', uid)` or `where('toUserId', '==', uid)`.
5. **ID Poisoning**: creating `/posts/` with a 150-character or symbol-injected ID.
6. **Fake Initial Like Count**: creating a post with `likesCount: 9999`.
7. **Timestamp Forgery**: creating a post with `createdAt: 2020-01-01T00:00:00Z` instead of server `request.time`.
8. **Orphan Comment**: creating `/posts/nonexistent/comments/c1`.
9. **Unsynced Like Inflation**: updating `posts/{id}.likesCount` by `+50` instead of `+1` with matching `likes/{uid}` record.
10. **Self-Connection**: creating a connection where `fromUserId == toUserId`.
11. **Terminal State Reopen**: updating a connection from `accepted` back to `pending`.
12. **Unverified Write**: attempting to write to `/posts` when `request.auth.token.email_verified == false`.
