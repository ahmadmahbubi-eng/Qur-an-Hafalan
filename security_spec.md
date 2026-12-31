# Security Specification — QUR'AN HAFALAN PARA SAHABAT (Owner-Only Visitor & Download Analytics)

## 1. Data Invariants
1. **Strict Owner-Only Analytics Read Access**: Only the verified app owner (`ahmadmahbubi@gmail.com` with `email_verified == true`, or a trusted doc in `/admins/{uid}`) may `get`, `list`, or `delete` documents in `/app_events` or `list` `/visitor_profiles`. Regular users and unauthenticated visitors MUST receive `PERMISSION_DENIED`.
2. **Append-Only Telemetry Integrity**: `/app_events/{eventId}` documents are immutable after creation (`allow update: if false`), MUST carry an exact server timestamp (`createdAt == request.time`), MUST adhere to exact key allowlists (`hasAll` + `hasOnly`), and MUST enforce strict string length limits and `isValidId` path hardening.
3. **Zero Identity Spoofing**: If a visitor attaches `userUid` or `userEmail` to an `/app_events` document, they MUST be authenticated with a verified email and `userUid == request.auth.uid` and `userEmail == request.auth.token.email`.
4. **PII Isolation**: `/visitor_profiles/{userId}` contains personal email & name data and MUST NEVER be readable by any signed-in user other than `isOwner(userId)` or `isAdmin()`.
5. **Immutable Audit Fields**: In `/visitor_profiles/{userId}`, `uid` and `firstSeenAt` cannot change after creation, and `lastSeenAt` must equal `request.time`.
6. **Zero Client Privilege Escalation**: `/admins/{adminUid}` denies all client `create`, `update`, and `delete` operations.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated List Scrape (`/app_events`)**: Unauthenticated client calls `getDocs(collection(db, 'app_events'))`.
2. **Regular Signed-In User List Scrape (`/app_events`)**: Authenticated user (`other@gmail.com`, `email_verified: true`) calls `getDocs(collection(db, 'app_events'))`.
3. **Unverified Admin Email Spoof (`/app_events`)**: Authenticated user with `email: 'ahmadmahbubi@gmail.com'` and `email_verified: false` attempts `getDocs` on `/app_events`.
4. **Shadow / Ghost Field Injection (`/app_events`)**: Visitor creates an event with an extra ghost key `{ ..., isAdmin: true }`.
5. **Client Timestamp Backdating (`/app_events`)**: Visitor creates an event with `createdAt: Timestamp.fromMillis(1000)` instead of `serverTimestamp()`.
6. **Identity Spoofing on Event Create (`/app_events`)**: Unauthenticated visitor or user `uid-A` creates an event claiming `userUid: 'uid-B'` or `userEmail: 'victim@gmail.com'`.
7. **Event Tampering / Update (`/app_events/{eventId}`)**: Any user (even admin) attempts `updateDoc` on an existing `/app_events/{eventId}`.
8. **ID Poisoning / Denial-of-Wallet (`/app_events/{eventId}`)**: Visitor writes to `/app_events/<200-char-invalid-id>` or injects a 50KB `detail` string.
9. **Cross-User PII Leak (`/visitor_profiles/{userId}`)**: Authenticated user `uid-A` attempts `getDoc` on `/visitor_profiles/uid-B` or `getDocs` on `/visitor_profiles`.
10. **Immutable Field Overwrite (`/visitor_profiles/{userId}`)**: Authenticated owner attempts `updateDoc` modifying `firstSeenAt` or `uid` on their own profile.
11. **Value Poisoning on Update (`/visitor_profiles/{userId}`)**: Authenticated owner updates allowed key `openCount` with a string `'9999'` or negative number `-5` or 500-char `deviceType`.
12. **Admin Self-Escalation (`/admins/{uid}`)**: Regular signed-in user attempts `setDoc(doc(db, 'admins', myUid), { email: 'me@gmail.com', createdAt: serverTimestamp() })`.
