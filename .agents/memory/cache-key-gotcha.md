---
name: Cache key construction gotcha
description: Mismatch between preload and endpoint cache keys for individual users; safe for consolidated groups.
---

# Cache key construction gotcha

`getCacheKey(prefix, params)` filters out only `undefined`/`null` params, then sorts and joins as
`durga-mobile:<prefix>:<k=v&...>`. An empty string `''` is NOT filtered — it becomes `group_id=`.

**The mismatch:** the background preload often builds keys with `group_id: group_id || ''`, while the
endpoints (e.g. /api/portfolio) pass `group_id` straight from `req.query` (which is `undefined` when
absent). So for an INDIVIDUAL user with no group:
- preload key:  `...:group_id=&invid=X&usr=Y`
- endpoint key: `...:invid=X&usr=Y`
These differ, so the preload does not warm the exact key the endpoint reads (pre-existing behavior).

**Why it didn't block the outage fix:** the actual outage was the CONSOLIDATED group case where
`group_id` is a real value (e.g. 2252) in BOTH preload and endpoint, so those keys match and the
durable snapshot layer works for it.

**How to apply:** If you want to maximize organic snapshot/cache hit rates for individual users, you'd
need to canonicalize param construction across preload and endpoints. Do this carefully — it changes
keys app-wide and can invalidate existing Redis entries. Left untouched intentionally to avoid risk.
