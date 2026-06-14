---
name: Finnsys external changes & cache staleness
description: Why data changed directly in the Finnsys backend doesn't appear in the app, and the required workaround.
---

# Finnsys external changes don't invalidate app caches

The app's caches (memory→Redis→Postgres) are only invalidated by mutations made *through the app*
(create/delete/map goals, etc.). Changes made directly in the Finnsys backend (or any external admin)
have NO invalidation hook, so the app serves stale data until the TTL expires — goals list is 24h
(`CACHE_TTL.FAMILY`), goal detail/investments/portfolio are 6h (`CACHE_TTL.PORTFOLIO`).

**Why:** there is no webhook/push from Finnsys; the backend is a read-through cache proxy.

**How to apply:** any user-facing screen that shows Finnsys-sourced data should expose a manual refresh
path that bypasses cache. Convention: endpoints accept `?refresh=1` to skip the cache read (see
/api/pandl, /api/goals, /api/goals/mapped-investments). Frontend wires pull-to-refresh via a
`forceRefreshRef` the queryFn reads to append `refresh=1`, then refetches. For components that cache
sub-fetches in local state (e.g. expanded goal cards), pass a bumped `refreshToken` to reset them.
