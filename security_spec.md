# Security Specification — NG-Flow Dokumen (6-Digit Credential Access)

## 1. Data Invariants
1. Every workspace has two distinct 6-digit numeric credential codes (`prodCode` and `engCode`, matching `^[0-9]{6}$`, `prodCode != engCode`).
2. `/credentials/{code}` allows exact-ID `get` only (`list` is strictly denied to prevent enumeration), and creation is atomically bound via `getAfter()` to a workspace whose `prodCode` or `engCode` matches `{code}`.
3. Production-only actions (creating pending tickets, submitting clarification from `need_info -> pending`) require `actorCode == workspace.prodCode`.
4. Engineering-only actions (requesting revision `pending -> need_info`, validating & solving `pending|need_info -> solved`, editing solved validation) require `actorCode == workspace.engCode`.
5. Terminal state lock: once a ticket reaches `status == 'solved'`, it can never be reverted to `pending`/`need_info` or deleted.
6. Every document write enforces strict `hasAll` / `hasOnly` field allowlists, string length bounds, bounded `tags` array (`1..10`), and server timestamps (`request.time`).

## 2. Dirty Dozen Rejected Payloads
1. Listing `/credentials` or `/workspaces` -> `PERMISSION_DENIED`.
2. Creating `/credentials/999999` pointing to an existing workspace without matching `prodCode`/`engCode` -> `PERMISSION_DENIED`.
3. Creating a workspace with `prodCode == engCode` or non-6-digit code -> `PERMISSION_DENIED`.
4. Submitting a Production clarification using `engCode` -> `PERMISSION_DENIED`.
5. Validating/solving a ticket using `prodCode` -> `PERMISSION_DENIED`.
6. Reverting a `solved` ticket back to `pending` -> `PERMISSION_DENIED`.
7. Deleting a `solved` ticket -> `PERMISSION_DENIED`.
8. Shadow field injection (`isAdmin: true`) on create or update -> `PERMISSION_DENIED`.
9. Oversized `rawText` (>2000 chars), `engSolution` (>3000 chars), or `dataUrl` (>260KB) -> `PERMISSION_DENIED`.
10. Unbounded `tags` array (>10 items or empty array) -> `PERMISSION_DENIED`.
11. Spoofed client timestamp on `createdAt`/`updatedAt` (`!= request.time`) -> `PERMISSION_DENIED`.
12. Mutating immutable fields (`id`, `workspaceId`, `createdByUid`, `createdAt`) -> `PERMISSION_DENIED`.
