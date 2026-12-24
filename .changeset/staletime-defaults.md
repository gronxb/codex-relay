---
"@codex-relay/mobile": patch
---

Give React Query a 30s default staleTime and longer cache windows for slow-changing data like models and rate limits, so screens stop refetching on every mount. Realtime thread queries and explicit refresh paths still always fetch fresh data.
