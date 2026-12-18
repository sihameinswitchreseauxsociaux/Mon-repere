# Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs exclusively to `userId` (`request.auth.uid == userId`), and its `ownerId` field must equal `userId` and remain immutable after creation.
2. No unauthenticated or unverified-email user (`request.auth == null` or `request.auth.token.email_verified != true`) may read or write any document.
3. Every `FileChunk` under `/users/{userId}/books/{bookId}/chunks/{chunkId}` cannot exist without a valid parent `BookRecord` at `/users/{userId}/books/{bookId}` owned by `request.auth.uid`, and its `bookId` must match the path `{bookId}`.
4. Every string, list, and binary chunk payload is strictly bounded in size to prevent Denial-of-Wallet attacks and stay safely below Firestore's 1 MiB document limit (`bin.size() <= 750000`, `cover.size() <= 250000`, `ann.size() <= 5000`).
5. All `createdAt` and `updatedAt` timestamps must equal server `request.time`; `createdAt` is immutable on update.
6. No shadow/ghost fields are allowed (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: `auth = null` attempting `get(/users/alice/books/b1)` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `auth = { uid: 'alice', token: { email_verified: false } }` attempting `create(/users/alice)` -> `PERMISSION_DENIED`.
3. **Cross-user read/list**: `auth = mallory` attempting `get` or `list` on `/users/alice/books` -> `PERMISSION_DENIED`.
4. **Cross-user ownerId spoofing on create**: `auth = mallory` creating `/users/mallory/books/b1` with `ownerId: 'alice'` -> `PERMISSION_DENIED`.
5. **Shadow/ghost field injection**: `auth = alice` creating `/users/alice/books/b1` with an extra `isAdmin: true` field -> `PERMISSION_DENIED`.
6. **ID poisoning (invalid characters/oversized ID)**: `auth = alice` writing `/users/alice/books/..%2Fevil` or 200-char ID -> `PERMISSION_DENIED`.
7. **Forged client timestamp**: `auth = alice` writing `createdAt: new Date(0)` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Mutating immutable ownerId or createdAt on update**: `auth = alice` updating `/users/alice/books/b1` changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Oversized string / list / chunk payload**: `auth = alice` writing a chunk with `bin.size() > 750000` or `title.size() > 200` -> `PERMISSION_DENIED`.
10. **Invalid enum value**: `auth = alice` writing `status: 'hacked'` or `kind: 'exe'` -> `PERMISSION_DENIED`.
11. **Orphaned chunk write**: `auth = alice` creating `/users/alice/books/nonexistent/chunks/0` without a parent `BookRecord` -> `PERMISSION_DENIED`.
12. **Chunk bookId mismatch**: `auth = alice` creating `/users/alice/books/b1/chunks/0` with `bookId: 'b2'` -> `PERMISSION_DENIED`.
