# Security Specification — TaniModal Firestore Rules

## 1. Data Invariants & Master Source of Truth

- **Master Source of Truth**: `projects/{projectId}` owns all subcollections (`budgetItems` and `transactions`). Every document stores `ownerId == request.auth.uid`.
- **Subcollection Master Gate**: Read, write, and delete operations on `projects/{projectId}/budgetItems/{budgetItemId}` and `projects/{projectId}/transactions/{transactionId}` MUST verify that parent `projects/{projectId}` exists and `parent.ownerId == request.auth.uid`.
- **Immutable Identity & Timestamps**: `ownerId`, `projectId`, and `createdAt` can NEVER be changed after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
- **Terminal State Lock**: Once a project's `status` becomes `'selesai'`, the project document is finalized and locked against further updates.
- **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
- **Zero Blanket List**: Every `allow list` enforces `resource.data.ownerId == request.auth.uid` (and parent ownership for subcollections).
- **Strict Keys & Bounds**: Every string validates `.size()` and regex where specified; `keys().hasAll(...) && keys().hasOnly(...)` blocks ghost/shadow fields on create, and `affectedKeys().hasOnly(...)` restricts every update action.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unauthenticated Project Create**: Anonymous/null auth creating `projects/proj1`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creating a project.
3. **Identity Spoofing on Create**: User A creating `projects/proj1` with `ownerId: "user_B"`.
4. **Shadow/Ghost Field Injection**: Creating a project with an extra key `isAdmin: true`.
5. **Resource Exhaustion / ID Poisoning**: Creating `projects/<200-char-invalid-id!@#>` or `name` > 120 chars.
6. **Client Timestamp Forgery**: Creating a project with `createdAt` set to a client-chosen past timestamp instead of `request.time`.
7. **Cross-Tenant Read/List**: User B attempting `get` or `list` on User A's project or subcollections.
8. **Orphaned Subcollection Write**: User A creating `projects/nonexistent_proj/transactions/tx1`.
9. **Parent Mismatch Injection**: Creating `projects/projA/transactions/tx1` with `projectId: "projB"`.
10. **Immutable Field Tampering**: Updating a transaction's `ownerId`, `projectId`, or `createdAt`.
11. **Terminal State Bypass**: Updating a project whose existing `status` is `'selesai'`.
12. **Value Poisoning on Whitelisted Update Field**: Updating `amount` on a transaction to `-50000` or `"invalid_string"`.
