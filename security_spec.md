# DriveDeck Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Email Verification**: All writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **PII Isolation**: User emails live exclusively under `/users/{userId}/private/info`, readable only by the owning user or bootstrapped app admin.
3. **Group Membership Master Gate**: All reads/writes on `/groups/{groupId}/listings` and `/groups/{groupId}/votes` require `exists(/databases/$(database)/documents/groups/$(groupId)/members/$(request.auth.uid))`.
4. **Privilege Escalation Prevention**: Users joining via an invite code must set `role == 'member'` and reference an active `/invites/{code}` matching `groupId`. Only an existing group `admin` can promote/demote another member's `role`.
5. **Atomic Membership Index**: Creating `/users/{userId}/memberships/{groupId}` requires atomic `existsAfter` verification of `/groups/{groupId}/members/{userId}` with matching `role`.
6. **Vote Integrity**: A vote at `/groups/{groupId}/votes/{voteId}` must have `voteId == listingId + '_' + request.auth.uid`, `uid == request.auth.uid`, and valid weight (`pass` = 0, `like` = 1, `want` = 3). Listing score updates by non-admins are restricted to vote counters and must occur atomically with the user's vote write.
7. **Temporal & Immutable Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdBy`, `addedBy`, `groupId`, and `uid` are immutable after creation.
8. **Size & Type Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars, `<= 256` chars for passkey credential IDs), every string has explicit `.size()` bounds, and arrays (`images`, `categorizedFeatures`, `transports`) are strictly capped.
9. **Passkey Credential Isolation (Max 1 Per Account)**: WebAuthn passkeys under `/users/{userId}/passkeys/primary` contain only public key metadata (maximum 1 per account enforced by singleton document ID `primary` on create) and are strictly readable, writable, and deletable only by the verified owner (`isVerifiedUser() && isOwner(userId)`), with `credentialId`, `uid`, `publicKey`, and `createdAt` immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection**: Creating a listing with extra field `isFeatured: true` -> denied by `keys().hasOnly(...)`.
2. **Self-Admin Promotion on Join**: Joining a group via invite with `role: 'admin'` -> denied by invite join check (`role == 'member'`).
3. **Member Role Escalation**: Non-admin member updating their own `/groups/{g}/members/{uid}` to `role: 'admin'` -> denied by `isGroupAdmin(g)`.
4. **Vote Forgery for Another User**: Writing `/groups/{g}/votes/{listing}_{otherUid}` with `uid: otherUid` -> denied by `uid == request.auth.uid` and `voteId` binding.
5. **Score Tampering Without Vote**: Non-admin updating `voteScore: 99999` on `/groups/{g}/listings/{l}` without an atomic vote document update -> denied by `getAfter(...)` check and numeric bounds.
6. **PII Snooping**: Authenticated user B calling `get` on `/users/{userA}/private/info` -> denied by `isOwner(userId)`.
7. **Unverified Email Spoof**: Request where `request.auth.token.email_verified == false` -> denied by `isVerifiedUser()`.
8. **Invite Enumeration**: Calling `list` on `/invites` or `/groups` -> denied (`allow list: if false`).
9. **ID Poisoning**: Creating a document with a 500-character ID or invalid symbols `../hack` -> denied by `isValidId()` / `isValidPasskeyId()`.
10. **Oversized String DoS**: Creating a listing with a 20,000-char `description` -> denied by `description.size() <= 5000`.
11. **Timestamp Forgery**: Creating a listing with backdated `createdAt` (`!= request.time`) -> denied by `incoming().createdAt == request.time`.
12. **Orphaned Listing Deletion**: Non-admin member B deleting a listing created by member A -> denied (`isGroupAdmin(groupId) || existing().addedBy == request.auth.uid`).
13. **Cross-User Passkey Snooping/Tampering**: User B reading, creating, or overwriting `/users/{userA}/passkeys/{credId}` -> denied by `isOwner(userId)`.

