---
"codex-relay": patch
"@codex-relay/mobile": patch
---

Compress secure transport payloads with raw deflate before encryption when both sides advertise support, so large thread history and file responses transfer much faster over slower links. Older clients and relays keep working uncompressed.
