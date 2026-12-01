# Firestore permissions and app behavior

## Current access model

`firestore.rules` uses default-deny and grants collection access according to user role and document ownership. The UI should surface permission-denied errors rather than silently presenting failed writes as successful.

## Chamber room schema parity finding

The chamber-room write helpers in `src/firebase.ts` send `participantUids` and `participants` when creating a room and when adding members. The current `hasValidChamberRoomFields` allowlist in `firestore.rules` does not include those fields. This causes chamber room create/update operations that include participant data to fail with `permission-denied` even for otherwise authorized Members or Founders.

Before deploying a rules change, add both fields to the chamber-room allowlist and validate them as bounded lists (maximum 250 entries), with participant map entries restricted to the fields the client writes (`uid`, `displayName`, `track`, `country`, optional `avatarUrl`). Preserve the existing Member-or-Founder authorization and creator/admin checks; do not solve the mismatch by broadening access to all authenticated users.

## Verification

Use the Firebase Emulator Suite rules unit testing to cover:

- authorized Member/Founder room creation with bounded participant data;
- rejection of Readers and unauthenticated users;
- rejection of oversized participant lists, malformed participant entries, and extra fields;
- permitted participant updates by the appropriate room admin;
- existing allowed and denied cases for user-private documents and public discussion rooms.

Do not deploy rules until these cases pass against the configured Firestore database.
