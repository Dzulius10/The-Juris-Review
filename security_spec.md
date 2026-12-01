# Security Specification — The Juris Review

## Data Invariants
1. **Default Deny**: All unmatched paths in Firestore reject all reads and writes (`allow read, write: if false;`).
2. **Strict Path Ownership & PII Isolation**:
   - Student email, reading history, study time telemetry, margin notes, and imported readings reside exclusively under `/users/{userId}` and its subcollections (`notes`, `customArticles`).
   - Only an authenticated user with a verified email (`request.auth.token.email_verified == true`) whose `request.auth.uid == userId` may `get`, `list`, `create`, `update`, or `delete` documents in their own subtree.
   - Cross-user reads, listings, and writes are strictly denied.
3. **Immutable Ownership & Timestamps**:
   - `uid` must match `userId` on creation and cannot be changed on update (`request.resource.data.uid == resource.data.uid`).
   - `createdAt` must equal `request.time` on creation and cannot be mutated on update (`request.resource.data.createdAt == resource.data.createdAt`).
   - `updatedAt` on `/users/{userId}` must equal `request.time` on create and update.
4. **Schema Completeness & Field Bounds**:
   - Every string, integer, list, and map field enforces explicit type and size constraints (`displayName` 1..80, `rawText` 1..60000, `bookmarkedIds` <= 200, `readingProgress` <= 300 keys, `studySecondsByDate` <= 400 keys, `dailyGoalMinutes` 5..480).
   - `theme` is restricted to `["white", "dark", "paper"]` and `fontSize` to `["sm", "md", "lg"]`.
   - `request.resource.data.keys().hasOnly(...)` prevents arbitrary extra field injection; `diff(resource.data).affectedKeys().hasOnly(...)` locks mutable update keys.

## Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write** to `/users/u1` -> Denied (`isOwner` requires `request.auth != null`).
2. **Unverified email token** writing `/users/u1` -> Denied (`email_verified == true` required).
3. **Cross-user access**: User A (`uid: "a"`) reading/writing `/users/b` or `/users/b/notes/n1` -> Denied (`request.auth.uid == userId`).
4. **UID hijacking on update**: User A changing `uid` field to `"b"` -> Denied (`uid` excluded from `affectedKeys().hasOnly(...)` and pinned to `resource.data.uid`).
5. **CreatedAt tampering on update**: Mutating `createdAt` -> Denied (`createdAt` pinned to `resource.data.createdAt`).
6. **Future/backdated `updatedAt`**: Passing client clock timestamp instead of `serverTimestamp()` -> Denied (`updatedAt == request.time`).
7. **Storage DoS via oversized string**: `displayName` > 80 chars or `rawText` > 60000 chars -> Denied (`size()` bounds).
8. **List bloat DoS**: `bookmarkedIds` > 200 entries or `readingProgress` > 300 keys -> Denied.
9. **Type confusion**: Sending `totalStudySeconds: "999"` or negative `-5` -> Denied (`is int && >= 0`).
10. **Invalid theme enum**: Setting `theme: "neon"` -> Denied (`in ["white", "dark", "paper"]`).
11. **Path traversal ID**: Document ID containing slashes or > 128 chars -> Denied (`isValidId`).
12. **Arbitrary field injection**: Adding `isAdmin: true` to `/users/{userId}` -> Denied (`hasOnly`).
