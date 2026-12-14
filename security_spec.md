# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` containing `email` and `biometricCredentialId` may only be read or written by `request.auth.uid == userId` (with verified email). `/emailLookups/{emailHash}` allows `get` only, never `list`, preventing contact enumeration.
2. **Identity Integrity**: Every message, call, contact, and profile document enforces `senderId == request.auth.uid`, `callerId == request.auth.uid`, `ownerId == request.auth.uid`, or `uid == request.auth.uid` on creation, and keeps creator/sender fields immutable on update.
3. **Master Gate & Membership Isolation**: Messages, call sessions, and ICE candidates under `/chats/{chatId}` verify membership in the parent chat on creation and single-document reads, and restrict list queries via `request.auth.uid in resource.data.memberUids` with `memberUids.size() <= 25`.
4. **Terminal Call Locking**: Voice call sessions in terminal states (`ended`, `declined`, `missed`) cannot be reopened or mutated.
5. **Strict Key & Size Enforcement**: Every document rejects unknown/ghost keys via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update, enforces `.size()` limits on all strings and lists, and enforces `request.time` on server timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Profile**: `{ uid, email, displayName, ..., isAdmin: true }` -> `PERMISSION_DENIED`
2. **Cross-User PII Read**: Authenticated User B attempts `get` on `/users/{userA}` -> `PERMISSION_DENIED`
3. **Directory Scraping**: Authenticated User B attempts `list` on `/emailLookups` or `/userDirectory` -> `PERMISSION_DENIED`
4. **Unverified Email Write**: Authenticated token with `email_verified: false` writes to `/chats/{chatId}` -> `PERMISSION_DENIED`
5. **Sender Spoofing in Message**: User A sends message to `/chats/{chatId}/messages/{msgId}` with `senderId: userB` -> `PERMISSION_DENIED`
6. **Orphaned Message Injection**: User A creates message under non-existent `/chats/nonexistent/messages/m1` -> `PERMISSION_DENIED`
7. **Non-Member Chat Read**: User C (not in `memberUids`) queries `/chats/{chatAB}/messages` -> `PERMISSION_DENIED`
8. **Oversized Payload / Denial of Wallet**: Message with 1MB `ciphertext` or 2KB document ID -> `PERMISSION_DENIED`
9. **Immutable Timestamp Forgery**: Message or Chat created with client-backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`
10. **Role Escalation in Chat Members**: Non-admin member updates their own `/chats/{chatId}/members/{uid}` `role` from `'member'` to `'admin'` -> `PERMISSION_DENIED`
11. **Terminal Call Resurrection**: Participant attempts to update a call session from `status: 'ended'` back to `'active'` -> `PERMISSION_DENIED`
12. **Client-Side Member List Tampering on Message**: User A inserts User C into `message.memberUids` when parent chat only contains `[userA, userB]` -> `PERMISSION_DENIED`
13. **Forged Support Ticket Author & Pre-Populated Admin Reply**: User A submits `/supportTickets/t1` with `authorId: userB` or pre-populated `adminReply` -> `PERMISSION_DENIED`
14. **Non-Admin Report Resolution Tampering**: User A updates `/reports/r1` `status` to `'dismissed'` or reads another user's report -> `PERMISSION_DENIED`
15. **Cross-User Block List Injection**: User B writes to `/users/userA/blockedUsers/userC` -> `PERMISSION_DENIED`
16. **Cross-User Hidden Content Tampering**: User B writes or lists `/users/userA/hiddenContent` -> `PERMISSION_DENIED`
17. **Self-Verification & Moderation Bypass**: Non-admin User A attempts to set `verifiedBadge: true` or `accountStatus: 'active'` on `/userDirectory/{userA}` -> `PERMISSION_DENIED`
18. **Non-Admin Team Role Escalation**: Non-admin User B attempts to create or update `/admins/{userB}` -> `PERMISSION_DENIED`
