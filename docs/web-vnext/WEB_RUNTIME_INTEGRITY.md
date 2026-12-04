# Web — Runtime Integrity (B1–B5)

Architecture unchanged: `React UI ⇄ typed RPC ⇄ Domain Worker (VaultRuntime + CoreAuthority + SQLite WASM) ⇄ encrypted IndexedDB`.

Status: **B1 DONE · B2 DONE · B3 DONE (existing + negative tests) · B4 DONE · B5 PARTIAL** (see §5).

## B1 — RPC serialization and consistency

`web/src/runtime/worker/rpc-queue.ts` (new), wired in `domain.worker.ts`.

Before: every message started an independent `async` IIFE, so two commands could interleave across
`await persist(...)`. A newer snapshot could be overwritten by an older one, and an ack did not
guarantee that _that_ revision was the one on disk.

Now:

- every command runs on one serial chain (`runExclusive`), persisting before the next starts;
- a failed command never poisons the chain;
- queries wait for the chain tail and do **not** extend it; a mutation waits for in-flight queries,
  so a query cannot observe "memory mutated, disk not yet written";
- lifecycle commands (`create_vault`, `unlock`, `lock`, `reset_local_data`, `restore_backup`, `seed_demo`)
  bump a session epoch; a request that straddles the boundary gets `STATE_LOCKED` instead of leaking
  into the next session;
- responses carry the epoch; `DomainClient` drops responses older than the epoch it has observed.

Not claimed: disabled buttons. Write safety is enforced in the worker, not the UI.

## B2 — Multi-tab fencing

Before: `writeVault()` wrote unconditionally; the lease was only checked in the UI. A tab that lost the
lease could still persist an old snapshot.

Now (`storage/indexed-db.ts` + `storage/lease.ts`):

- `LeaseRecord` carries a monotonic `epoch`; it increments only when ownership changes and stays stable
  across the owner's own heartbeat (otherwise the fence would invalidate itself);
- `writeVaultFenced(record, {ownerId, epoch}, options)` performs **one IndexedDB readwrite transaction**
  over the `vault` and `lease` stores and refuses to write when the lease is missing, owned by someone
  else, expired, or the epoch differs;
- the same transaction can extend the lease, so a write and its liveness proof are atomic;
- an older `graphRevision` can never overwrite a newer stored snapshot (`conflict`);
- `createVault` uses `expectAbsent`, so two tabs that both believe "no vault" cannot both create one;
- losing the lease stops the heartbeat and the old writer's next persist fails with `LEASE_LOST`.

## B3 — Persist-before-ack (existing behaviour, now covered negatively)

- `CoreAuthority.commit()` awaits `persistNow()`; the RPC ack is only sent afterwards.
- `VaultRuntime.persist()` sets `lastSaveOk = false` on failure, then rethrows — the command fails, the
  UI shows a user-readable error, and `VaultStatus.persisted` is false.
- A subsequent successful command writes the **full** snapshot, so a previously failed change is not
  silently lost; it is re-persisted. The UI is not told "saved" while a save is failing.
- Verified by unit tests for fencing/conflict and by the existing wrong-password / tampered-container E2E.

## B4 — Atomic restore

Before: the in-memory authority was swapped **before** the new session key was derived and before the
fenced commit; a failure could leave the process in a half-restored state.

Now: container validation → staging SQLite validation + `exportPayload` → new key derivation → fence
check → build the new authority → fenced persist → only then close the old driver. On failure the new
driver is closed and `driver/authority/session/demoMode/lifecycle` are restored to their previous
values; the persisted vault is untouched because the write never happened.

Covered by `E2E-11` (export → reset → restore deep-equivalence) and `E2E-13` (tampered container:
auth fails, old vault intact).

## B5 — Lock / hidden / auto-lock

- `lock` terminates the worker and rejects all in-flight requests; the new worker boots locked, so
  search indexes, canvases and forms are gone with the old worker.
- Auto-lock now uses an **absolute wall-clock deadline** plus a timer: background timer throttling can no
  longer extend the real lock time; returning to the tab re-checks the deadline.
- `pagehide` terminates the worker; a BFCache restore (`pageshow`, `persisted`) re-runs `lock()`.
- Web does **not** provide a `FLAG_SECURE` equivalent — the privacy veil on `visibilitychange` is a
  best-effort DOM cover, and the docs say so. Print/clipboard cannot be blocked by the platform.

## Evidence

- `web/tests/unit/runtime-integrity.test.ts` — 11 tests (serialization order, failure isolation,
  read/mutation ordering, stale epoch, fence owner/epoch/expiry, create race, older-revision conflict,
  lease extension).
- `web/tests/unit/lease.test.ts` — 5 tests (existing lease semantics).
- `web/tests/e2e/*` — 29 chromium cases incl. multi-tab single-writer, restore, tamper, offline reload,
  privacy canary.
