# Feature spotlights — portal side

The desktop spotlight system (in-app product tours) is **defined and
authored entirely on the desktop side** — see
`otto-job-tracker/docs/feature-spotlights.md` for the playbook.

This portal piece exists for **one purpose only**: to take a misbehaving
spotlight off the air without shipping a new desktop build.

---

## TL;DR

If you (the user) say *"a spotlight is broken in production, kill it"*:

1. Open [`server/portal/feature-flags.ts`](../server/portal/feature-flags.ts).
2. Add the spotlight's id to the `DISABLED_FEATURES` set:
   ```ts
   const DISABLED_FEATURES = new Set<string>([
     "patient-tracking-2026-05",  // ← add the id here
   ]);
   ```
3. Push to main. Portal auto-deploys.
4. Within ~30 minutes (the desktop's React-Query staleTime), every
   running desktop client stops surfacing it.

To re-enable: remove the id, push, redeploy. Same propagation window.

**You will almost never need to add a spotlight here.** The only time
you do is when you want to *suppress* one that's already shipped.

---

## What this endpoint actually does

```
POST /license/v1/feature-flags
  body: { hostToken }
  → { disabledFeatureIds: string[] }
```

- **Host-token authed.** Uses the same SHA-256-of-token check as the
  other `/license/v1/*` endpoints.
- **Rate limited** at 60/min per host, per IP.
- **`Cache-Control: no-store`** — no proxy caching.
- **Stateless.** No DB writes; no schema. The `DISABLED_FEATURES` set
  is hardcoded; redeploy to change it. (If you ever want runtime
  control, see "Future work" below.)

The desktop client polls this on a 30-minute staleTime via React Query.
It treats network failures or unactivated hosts as "no overrides" so
spotlights still render in dev / offline windows.

---

## Why opt-out (not opt-in)

The earlier design required adding every spotlight id to an
`ENABLED_FEATURES` list before it would surface. That meant shipping a
spotlight required edits in **two repos**, easy to forget. Default-on
removes that footgun: if a spotlight is in the desktop registry, it's
live. The portal only steps in when something needs to be killed.

---

## Future work (NOT live today)

- **Gradual rollouts.** Stable bucketing helper for hashing
  (officeId, featureId) → 0..99 lives commented at the bottom of
  `feature-flags.ts`. Lift it back into the handler when there's an
  admin UI to toggle percentages without redeploying.
- **DB-backed kill-switch.** Today the disabled set is hardcoded —
  flipping a kill-switch requires a portal deploy. If we want
  customer-success or on-call to flip a switch from a portal page,
  move the set to a small `feature_flags` table.

Don't pre-build either of these. Ship them when they earn it.
