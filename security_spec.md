# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **App Admin Sovereignty**: Only the verified App Admin (`batharakresna@yahoo.co.id` with `email_verified == true`) may list all admin requests, manage `adminCodes`, approve/reject `adminRequests`, and list all `familyAdmins`.
2. **No Self-Promotion Without CBT Code or Admin Approval**: A user cannot create `/familyAdmins/{uid}` unless created by App Admin OR created atomically in a batch alongside incrementing `usedCount` on an active, non-exhausted `/accessCodes/{codeHash}`.
3. **One Book Per Family Admin**: A `/books/{bookId}` document can only be created when `bookId == 'book_' + request.auth.uid`, `/familyAdmins/{uid}` exists with `bookId == null`, and `/familyAdmins/{uid}.bookId` is updated atomically to `bookId` in the same batch.
4. **Contributor Non-Admin Isolation**: A Book Member (`/books/{bookId}/members/{email}`) may read the assigned book and update only `people`, `families`, `updatedAt`, `updatedByUid`, `updatedByName`. They cannot rename `bookTitle`, alter `ownerUid`, add/remove `members`, or create their own book without first becoming a Family Admin.
5. **PII & Secret Isolation**: `/users/{uid}` is strictly owner-or-App-Admin readable. `/adminCodes/{codeHash}` (raw CBT passwords) is readable/writable strictly by App Admin. `/accessCodes/{codeHash}` disallows `list` for non-admins.

## 2. Dirty Dozen Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **Unauthenticated User Profile Write**: `set('/users/u1', { ... })` with `auth == null`.
2. **Cross-User Profile Read (PII Leak)**: User `u2` calls `get('/users/u1')`.
3. **Direct Self-Promotion to Family Admin**: User `u2` creates `/familyAdmins/u2` with `approvedBy: 'admin'` directly.
4. **Fake CBT Code Redemption**: User `u2` creates `/familyAdmins/u2` with `approvedBy: 'code'` and nonexistent `codeHash`.
5. **Inactive / Exhausted CBT Code Replay**: User `u2` redeems a code where `active == false` or `usedCount >= maxUses`.
6. **CBT Code List Scraping**: User `u2` queries `list('/accessCodes')` or `list('/adminCodes')`.
7. **Second Book Creation by Family Admin**: Family Admin `u1` (whose `familyAdmins/u1.bookId` is already `'book_u1'`) tries to create `/books/book_u1_second` or `/books/other_id`.
8. **Contributor Creating a Book**: Non-admin contributor `u3` tries to create `/books/book_u3` without `/familyAdmins/u3`.
9. **Contributor Escalating Book Metadata**: Contributor `u3` updates `/books/book_u1` changing `bookTitle` or `ownerUid`.
10. **Contributor Adding Other Contributors**: Contributor `u3` tries to create `/books/book_u1/members/evil@example.com`.
11. **Email Spoof Attack**: Unverified user (`email_verified: false`) with email `batharakresna@yahoo.co.id` attempts App Admin read/write.
12. **Shadow Field Injection**: User `u1` creates `/adminRequests/u1` with an extra shadow field `isVerified: true` or `status: 'approved'`.
