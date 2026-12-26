# Keep Notes Security Specification

## Data Invariants
1. **Default Deny**: All unmatched paths deny read and write operations.
2. **Ephemeral Sync Collection (`/keep_notes_sync/{syncId}`)**:
   - Listing (`allow list`) is strictly forbidden to prevent enumerating or scraping encrypted note IDs.
   - Document IDs must pass `isValidId(syncId)` (`^[a-zA-Z0-9_\-]+$`, length `<= 128`).
   - Payloads must match the exact required key set `['v', 'salt', 'iv', 'payload', 'ts']` with no extra/shadow fields.
   - `v` must be the integer `1`.
   - `salt` (16–64 chars), `iv` (12–64 chars), and `payload` (1–65536 chars) must be base64 strings matching `^[A-Za-z0-9+/=]+$`.
   - `ts` must equal `request.time` (server timestamp).
3. **Personal Notes Collection (`/users/{userId}/notes/{noteId}`)**:
   - Accessible exclusively to verified authenticated users whose `request.auth.uid == userId`.
   - `ownerId` must equal `request.auth.uid` on create and remain immutable on update.
   - `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time`.
   - Strict key allowlisting prevents shadow field injection.
   - `allow list` verifies `resource.data.ownerId == request.auth.uid`.

## Adversarial Test Cases
1. Shadow field injection on `/keep_notes_sync/DR1124` (`isAdmin: true`) -> DENIED.
2. Invalid version (`v: 2`) on `/keep_notes_sync/DR1124` -> DENIED.
3. Oversized payload (`> 65536` chars) on `/keep_notes_sync/DR1124` -> DENIED.
4. Non-base64 payload (`"<script>"`) on `/keep_notes_sync/DR1124` -> DENIED.
5. Client-spoofed timestamp (`ts: 123456`) on `/keep_notes_sync/DR1124` -> DENIED.
6. Collection listing query on `/keep_notes_sync` -> DENIED.
7. Invalid document ID containing spaces or symbols -> DENIED.
8. Reading another user's `/users/{otherUid}/notes/{noteId}` -> DENIED.
9. Unverified email user writing to `/users/{uid}/notes/{noteId}` -> DENIED.
10. Mutating `ownerId` or `createdAt` on `/users/{uid}/notes/{noteId}` update -> DENIED.
11. Injecting extra field on `/users/{uid}/notes/{noteId}` -> DENIED.
12. Unlisted path `/admin/settings` read or write -> DENIED.
