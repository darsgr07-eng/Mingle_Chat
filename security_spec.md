# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Owner-Only Account PII**: A `/users/{userId}` document can only be read, created, or updated by `request.auth.uid == userId` with a verified user token.
2. **Non-Enumerable User & Phone Uniqueness Lookup**: `/userLookup/{lookupId}` forbids `list` queries (`allow list: if false`). Keys `em_*` and `ph_91*` enforce `incoming().uid == request.auth.uid` on create and `existing().uid == request.auth.uid` on update/delete so no two users can claim the same `+91` 10-digit phone number.
3. **Contact Isolation**: `/users/{userId}/contacts/{contactId}` requires `ownerId == request.auth.uid` and `userId == request.auth.uid`.
4. **Chat Thread Membership**: `/chats/{chatId}` enforces bounded `participantIds` (`1 <= size <= 25`), requires `request.auth.uid in participantIds`, and forbids changing `ownerId` or `createdAt` after creation. Community-type chats allow verified users to append only themselves to `participantIds`.
5. **Message Master Gate & Sync**: `/chats/{chatId}/messages/{messageId}` verifies parent chat existence and membership via `get(/databases/$(database)/documents/chats/$(chatId))` on create, and enforces `senderId == request.auth.uid` (or `demo_*` by chat owner).
6. **Call Terminal State Lock**: `/calls/{callId}` locks updates once `status` reaches `'ended'`, `'declined'`, or `'missed'`.
7. **Owner-Only Status Delete & View Receipts**: Only `existing().ownerId == request.auth.uid` can delete `/statuses/{statusId}`, and `/statuses/{statusId}/views/{viewerId}` restricts `get` and `list` strictly to `statusOwnerId == request.auth.uid`.
8. **Admin-Only Channel Posts**: Only the channel's `ownerId` (`get(.../channels/{channelId}).data.ownerId == request.auth.uid`) can create or delete `/channels/{channelId}/posts/{postId}`.
9. **Community Membership & Admin Control**: Only community `ownerId` can edit metadata/groups or delete `/communities/{communityId}`; verified users may join/leave via `memberIds` only.
10. **Bug Report Isolation**: `/bugReports/{reportId}` restricts `get` and `list` to `existing().ownerId == request.auth.uid`, forces initial `status == 'open'`, and forbids tampering.
11. **Server Temporal Integrity**: All `create` operations require `createdAt == request.time && updatedAt == request.time`, and all `update` operations require `updatedAt == request.time` and `createdAt == existing().createdAt`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User**: Creating `/users/{uid}` with extra field `isAdmin: true`. -> Rejected by `keys().hasOnly(...)`.
2. **Duplicate Phone Claim Hijack**: Updating `/userLookup/ph_919876543210` owned by another user. -> Rejected by `existing().uid == request.auth.uid`.
3. **Oversized ID Poisoning**: Creating `/chats/{150_char_id}` -> Rejected by `isValidId()`.
4. **Unbounded Participant Array**: Creating `/chats/{chatId}` with 30 UIDs in `participantIds`. -> Rejected by `participantIds.size() <= 25`.
5. **Timestamp Forgery**: Creating `/chats/{chatId}/messages/{msgId}` with client-supplied `createdAt: "2020-01-01T00:00:00Z"`. -> Rejected by `incoming().createdAt == request.time`.
6. **Cross-User Status Viewer Snooping**: Listing `/statuses/{statusId}/views` as a non-owner. -> Rejected by `existing().statusOwnerId == request.auth.uid`.
7. **Non-Owner Status Delete**: Deleting `/statuses/{statusId}` as a non-owner. -> Rejected by `existing().ownerId == request.auth.uid`.
8. **Unauthorized Channel Post**: Creating `/channels/{channelId}/posts/{postId}` when not channel `ownerId`. -> Rejected by Master Gate `get(.../channels/{channelId}).data.ownerId == request.auth.uid`.
9. **UserLookup Directory Scraping**: Running `list` on `/userLookup`. -> Rejected by `allow list: if false`.
10. **Terminal Call Mutation**: Updating `/calls/{callId}` when `existing().status == 'ended'`. -> Rejected by terminal state lock.
11. **Bug Report Cross-User Read**: Listing `/bugReports` without `ownerId == request.auth.uid`. -> Rejected by `existing().ownerId == request.auth.uid`.
12. **Unverified Email Bypass**: Attempting write with `email_verified: false`. -> Rejected by `isVerifiedUser()`.
