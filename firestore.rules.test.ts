/**
 * Phase 0 Dirty Dozen Security Test Specification for firestore.rules.
 * Executed conceptually / against @firebase/rules-unit-testing when emulator is available.
 */
export const DIRTY_DOZEN_CASES = [
  { name: '1. Unauthenticated read on /users/alice/books/b1', expect: 'PERMISSION_DENIED' },
  { name: '2. Unverified email write on /users/alice', expect: 'PERMISSION_DENIED' },
  { name: '3. Cross-user list on /users/alice/books', expect: 'PERMISSION_DENIED' },
  { name: '4. ownerId spoofing on create /users/mallory/books/b1', expect: 'PERMISSION_DENIED' },
  { name: '5. Ghost field isAdmin:true on BookRecord create', expect: 'PERMISSION_DENIED' },
  { name: '6. Oversized or non-alphanumeric bookId (>128 chars)', expect: 'PERMISSION_DENIED' },
  { name: '7. Client-forged createdAt timestamp != request.time', expect: 'PERMISSION_DENIED' },
  { name: '8. Mutating ownerId/id/createdAt on BookRecord update', expect: 'PERMISSION_DENIED' },
  { name: '9. Oversized chunk bin (>750000 bytes) or title (>200 chars)', expect: 'PERMISSION_DENIED' },
  { name: '10. Invalid status/kind enum on BookRecord', expect: 'PERMISSION_DENIED' },
  { name: '11. Orphaned FileChunk without existing parent BookRecord', expect: 'PERMISSION_DENIED' },
  { name: '12. FileChunk bookId mismatch against parent path', expect: 'PERMISSION_DENIED' }
];
