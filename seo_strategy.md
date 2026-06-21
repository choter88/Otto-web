# SEO Strategy

## In scope
- Public marketing pages under `/portal`:
  - `/portal`
  - `/portal/demo`
  - `/portal/get-desktop`
  - `/portal/get-desktop/install-setup`
  - `/portal/get-desktop/update-recover`
- Public utility/auth pages that can still be crawled if linked or present in sitemap:
  - `/portal/login`
  - `/portal/signup`
  - `/portal/verify-email`
  - `/track/:token`
  - `/auth`
  - `/accept-invite/:token`
  - `/sms-opt-in`

## Out of scope
- Authenticated dashboard routes:
  - `/dashboard/**`
  - `/important`
  - `/admin`
  - `/office-setup`
  - `/portal/dashboard`
  - `/portal/billing`
  - `/portal/super-admin`

## Target audience
- Private optometry practices
- Optical managers and staff evaluating job/order tracking software

## Primary keywords
- optical order tracking software
- optometry practice order tracking
- optical lab worklist software
- optometry job management software

## Notes
- Framework is Vite + React + Wouter served by Express.
- Public routes are client-rendered in a shared SPA shell unless a server route explicitly returns HTML or static assets.

## Dismissed categories
- (None yet)
