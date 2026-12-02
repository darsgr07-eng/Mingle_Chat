# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Owner-Only Account PII**: A `/users/{userId}` document can only be read, created, or updated by `request.auth.uid == userId` with a verified email token.
2. **Non-Enumerable User Lookup**: `/userLookup/{lookupId}` forbids `list` queries (`allow list: if false`) and allows creating/updating only if `incoming().uid == request.auth.uid`.
3. **Contact Isolation**: `/users/{userId}/contacts/{contactId}` requires `ownerId == request.auth.uid` and `userId == request.auth.uid`.
4. **Chat Thread Membership**: `/chats/{chatId}` enforces bounded `participantIds` (`1 <= size <= 25`), requires `request.auth.uid in participantIds`, and forbids changing `ownerId` or `createdAt` after creation.
5. **Message Master Gate & Sync**: `/chats/{chatId}/messages/{messageId}` verifies parent chat existence and membership via `get(/databases/$(database)/documents/chats/$(chatId))` on create, enforces `senderId == request.auth.uid` (except seeded demo messages created by chat `ownerId` during first-time onboarding? Wait: even cleaner—for seeded demo chats, the signed-in user is `ownerId` and `senderId` is checked or we store `authorId == request.auth.uid`! Wait: let's check! If a signed-in user seeds a demo chat with Aarav Sharma so their inbox isn't empty, if `senderId` is `'demo_aarav'`, then `senderId == request.auth.uid` would reject creating Aarav's initial greeting! Let's handle that cleanly: either add an `authorUid` field that equals `request.auth.uid` OR allow `senderId == request.auth.uid || (senderId.matches('^demo_.*') && get(/databases/$(database)/documents/chats/$(chatId)).data.ownerId == request.auth.uid)`! That way real users can NEVER spoof another real UID, AND the chat owner can seed demo contact welcome messages cleanly! Even better, for `update` on messages, only `senderId == request.auth.uid` can delete-for-everyone or edit, while any chat participant can star, react, or mark read/delivered!).
6. **Call Terminal State Lock**: `/calls/{callId}` locks updates once `status` reaches `'ended'`, `'declined'`, or `'missed'`.
7. **Server Temporal Integrity**: All `create` operations require `createdAt == request.time && updatedAt == request.time`, and all `update` operations require `updatedAt == request.time` and `createdAt == existing().createdAt`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User**: Creating `/users/{uid}` with extra field `isAdmin: true`. -> Rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on Chat**: Creating `/chats/{chatId}` with `ownerId: "victim_uid"`. -> Rejected by `incoming().ownerId == request.auth.uid`.
3. **Oversized ID Poisoning**: Creating `/chats/{150_char_id}` -> Rejected by `isValidId()`.
4. **Unbounded Participant Array**: Creating `/chats/{chatId}` with 30 UIDs in `participantIds`. -> Rejected by `participantIds.size() <= 25`.
5. **Timestamp Forgery**: Creating `/chats/{chatId}/messages/{msgId}` with client-supplied `createdAt: "2020-01-01T00:00:00Z"`. -> Rejected by `incoming().createdAt == request.time`.
6. **Cross-User PII Snooping**: Reading `/users/other_uid` as signed-in attacker. -> Rejected by `request.auth.uid == userId`.
7. **Directory Scraping**: Running `list` on `/userLookup`. -> Rejected by `allow list: if false`.
8. **Blanket Chat Scraping**: Querying `/chats` without `where('participantIds', 'array-contains', uid)`. -> Rejected by `request.auth.uid in existing().participantIds`.
9. **Immutable Field Tampering**: Updating `/chats/{chatId}` to change `ownerId` or `createdAt`. -> Rejected by `affectedKeys().hasOnly(...)` and immutability check.
10. **Terminal Call Mutation**: Updating `/calls/{callId}` when `existing().status == 'ended'` to change `status` back to `'ringing'`. -> Rejected by terminal state lock.
11. **Value Type Poisoning**: Updating `unreadCount` on `/chats/{chatId}` with a 1MB string instead of a number. -> Rejected by `isValidChatThread(incoming())`.
12. **Unverified Email Bypass**: Attempting write with `email_verified: false`. -> Rejected by `isVerifiedUser()`.
