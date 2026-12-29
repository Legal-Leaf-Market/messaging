# Private Line → HOC driver assignment feed (draft)

Dependency: HOC courier integration branch. Existing Private Line remains system of record. No new courier order creation, handoff, payment, or dispatch behavior in this slice.

The isolated setup migration adds disabled-by-default, explicit UUID-to-UUID driver and order/org grants; only administrators may provision them. Service-role-only `cc_hoc_assignment_feed` rechecks active membership, current NDA, assigned driver, active client org, courier kind, allowed status and explicit per-order consent. This returns a stable source reference, status, optional due timestamp and stop counts only. Distinct from Legal Leaf private/internal fulfillment. No addresses, cargo/notes, contacts, tracking links, or client financial data.

Edge function `hoc-assignment-feed` verifies a scoped HMAC SHA-256 request with UTC seconds (±60s) and UUID. Shared 32-byte hex signing secret goes in the two servers' secret stores only; never in client code, logs, repo or PR. Neither HOC auth token nor Private Line service credential crosses the bridge. Read-only replay inside the bounded window is possible; no writes use this protocol. Review rate limits, key rotation and request-size enforcement at gateway before deployment. Feature flag `HOC_COURIER_BRIDGE_ENABLED=true` is required on both sides. Configure Private Line gateway JWT verification off **only for this function** when deploying the HMAC-protected endpoint; do not disable other functions' auth. No actual deployment, secret setup, or identity grants here.

Tests:
- `node --test tests/hoc-assignment-feed.test.mjs`
- Disposable DB only: run existing `bash tests/pg.sh` then psql to its isolated localhost:54329 test DB with `-v ON_ERROR_STOP=1 -f setup-hoc-assignment-feed.sql` and `-f tests/hoc-assignment-feed.sql`. Never use production.
- Run existing Private Line full suite; test release with real synthetic driver + two orgs, revocation/NDA version rotation, no client or unbound driver, no assignment after reassignment, and no unintended visibility of existing company or Legal Leaf jobs.
- Deno build and deployment preview proof pending. No production until both branches reviewed, homegrown tests passed, and owner approval.
