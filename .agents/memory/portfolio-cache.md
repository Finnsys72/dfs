---
name: Portfolio cache topology
description: How the multi-tier portfolio cache works and why a durable Postgres snapshot tier exists.
---

# Portfolio cache topology

Reads go: in-memory map → Redis (Upstash) → Postgres `portfolio_snapshots` (durable tier).
Writes (`setCache`) go to all three for durable prefixes; ephemeral data (cart, notifications, auth) is Redis/memory only.

**Why the Postgres tier exists:** Redis was migrated Mumbai→US Upstash. A cold US Redis turned
every consolidated/family portfolio view into a live Finnsys `pandl` fetch that times out (~120s),
showing "Unable to load portfolio" for live clients. The nightly "Daily Cache Refresh" (12:05 AM IST)
only CLEARS Redis — it never warms it — so after every wipe the app was one slow live fetch away from
failure again.

**Key non-obvious facts:**
- The app does NOT store client credentials, so the server cannot warm arbitrary users. Snapshots
  populate organically: each client's login preload + endpoint fetches write through to Postgres.
- `getFromCache` serves a Postgres snapshot only if fresh within ~48h, and re-warms Redis on a PG hit.
- `serveStaleSnapshot` (used in the catch/failure paths of /api/portfolio, /api/sip, /api/xirr,
  /api/portfolio-summary) serves last-known data of ANY age when a live fetch fails — strictly better
  than returning an error.
- Snapshots are pruned after ~30 days by `cleanupOldSnapshots`, called from the nightly job.

**How to apply:** Any new heavy/slow portfolio endpoint should write through `setCache` with a durable
prefix (see `DURABLE_SNAPSHOT_PREFIXES`) and add a `serveStaleSnapshot` fallback in its failure path so
it survives Redis cold-starts and Finnsys timeouts.
