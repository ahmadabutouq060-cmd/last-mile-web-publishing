---
name: Bun lockfile download addresses
description: Adding, updating or overriding a package with bun on Replit
---

Running bun add, or bun install after changing overrides, on Replit rewrites every bun.lock entry with a Replit-internal package address.

**Why:** the project also builds outside Replit (Lovable, Netlify), where those addresses cannot be reached.

**How to apply:** after adding a package, restore bun.lock, add only the new entries with an empty address field, then confirm with bun install --frozen-lockfile.
