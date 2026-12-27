# IDEABASE release audit

## Included hardening
- Vite minimum dependency raised to 5.4.21, which includes fixes for published Vite 5 security advisories affecting earlier 5.4 releases.
- Cloudflare Pages `_headers` and `_redirects`: CSP, HSTS, frame denial, MIME sniffing protection, referrer policy, permissions policy and cross-origin policies.
- Supabase RLS remains enabled for profiles, ideas and payment submissions. Published reports require an active membership or admin access at the database policy layer.
- Payment screenshot bucket is private, max 5 MB, and limited to JPEG, PNG and WEBP. Client-side checks match the bucket allowlist.
- Admin approval/rejection remains guarded by `is_admin()` inside security-definer RPCs.
- Official public logo, SVG mark, PNG favicon and Apple touch icon are included.
- No production `.env` or Supabase service-role secret is included.

## Checks performed in this environment
- 15 TypeScript/TSX files transpiled: zero syntax diagnostics.
- Relative import resolution and named-export checks: passed (zero missing exports).
- CSS parser: passed.
- `package.json` and `tsconfig.json`: valid JSON.
- SQL policy/static security assertions: passed.
- Public logo/favicon/touch-icon files: present and PNG signatures/dimensions verified.
- ZIP integrity: verified after packaging.

## Checks not completed
- `npm install` could not reach `registry.npmjs.org` because DNS/network access returned `EAI_AGAIN`.
- Therefore `npm run build`, full TypeScript type-checking against installed dependency declarations, `npm audit`, browser E2E tests and live Supabase integration tests could not be run here. Do not treat this release as a verified successful production build until those checks pass in the deployment environment.

## Required before going live
1. Run `npm ci` (after generating/committing a lockfile in a network-enabled environment) or `npm install`, then `npm run build`.
2. Run `npm audit` and resolve all high/critical advisories.
3. Apply/review `supabase/schema.sql` in the production Supabase project; verify RLS and private storage policies in the dashboard.
4. Set production Supabase URL/anon key and Auth Site URL/redirect URLs. Never expose the service-role key to the browser.
5. Promote only the verified owner account to admin using the Auth user's UUID.
6. Test signup, email confirmation, Google OAuth (if enabled), password reset, payment upload, admin review, 30-day pass expiry and direct unauthorized API reads on the production staging project.
7. Verify Cloudflare Pages response headers and all routes (`/`, `/feed`, `/idea/:slug`, `/admin`, `/reset`) on the deployed domain.

Payment processing is manual review only; the app does not automatically verify wallet transfers or charge cards.


## Cloudflare Pages configuration
- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Node.js: 20+
- SPA fallback: `public/_redirects`
- Security headers/cache rules: `public/_headers`
- No Cloudflare Worker runtime or Pages Functions are required; Supabase is the backend.
