> **Payments changed:** the app now uses MyanMyanPay MMQR on a Cloudflare Worker. See `PAYMENTS.md`; it replaces the Pages and manual-payment notes below.

# IDEABASE — Independent Business Journal

A paid business-ideas and research publication founded by **AMEMEHTUN**.

## Product experience
- Minimal black-and-white editorial journal feed.
- Myanmar-first member library with searchable, category-filtered business reports and responsive reading cards.
- Long-form article pages with business overview facts, reading time, contents navigation, rich Markdown, tables, quotations and related reports.
- Paid-pass access for the journal and article routes.
- Supabase row-level security restricts published business ideas to active members and administrators.
- WordPress-inspired admin publishing desk with title/permalink, excerpt, formatting toolbar, Markdown editor, preview, draft/publish controls and structured business metadata.
- Existing member authentication, manual KBZPay/WavePay/AYA Pay payment review and admin publishing workflows are retained.
- Official logo, SVG mark, PNG favicon and Apple touch icon are served from `public/`.

## Local development

1. Install Node.js 20 or newer.
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `npm run dev`.
5. Verify a production build with `npm run build`.

## Production security checklist

- Keep `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the hosting provider's environment settings. Never place a Supabase `service_role` key in frontend variables or commit a real `.env` file.
- Apply and review `supabase/schema.sql` in the intended Supabase project. Confirm Row Level Security is enabled on all three application tables and the `payment-screenshots` bucket remains private.
- Create the first administrator only after signing up: in the Supabase SQL editor, run `update public.profiles set is_admin = true where id = '<YOUR_AUTH_USER_UUID>';` using your own verified Auth user UUID. Do not expose admin promotion in the client.
- In Supabase Auth settings, configure the production Site URL and exact redirect URLs for the production domain and `/reset`; enable email confirmation and set a strong minimum password length. Configure provider redirect URLs for Google OAuth if enabled.
- Enable Supabase Auth rate limits and bot protection/CAPTCHA appropriate to the deployment. Review project backups, database region, email delivery and recovery settings.
- Review payment submissions manually against the receiving wallet. The app does not verify wallet transactions automatically and must not grant membership based only on a client-side claim.
- Payment receipts are private, limited to JPG/PNG/WEBP and 5 MB. Use HTTPS in production.
- Cloudflare Pages security headers and cache policies are configured in `public/_headers` (copied to `dist/_headers` by Vite). The SPA fallback is configured in `public/_redirects` (copied to `dist/_redirects`). Verify effective headers after deployment.

## Deployment — Cloudflare Pages

This release is prepared for **Cloudflare Pages** (static hosting), not Vercel.

1. Push this project folder to a Git repository, or upload the project through the Cloudflare Pages Direct Upload workflow after building locally.
2. In Cloudflare Dashboard, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Framework preset: **Vite**. Root directory: the folder containing this `package.json` (leave blank if it is the repository root).
4. Build command: `npm run build`. Build output directory: `dist`.
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Environment variables** for both Preview and Production as appropriate. These are browser-visible public configuration values; never set a Supabase `service_role` key in a `VITE_` variable.
6. Set Node.js to version 20 or newer in the Pages build environment if a compatibility setting is available. Commit a lockfile (`package-lock.json`) from a network-enabled environment for reproducible builds, then use `npm ci` as the build install step if configured.
7. Deploy, then add your custom domain under **Custom domains** and wait for DNS/TLS activation.
8. In Supabase Auth, set the production Site URL to your Cloudflare Pages custom domain and add the exact production and password-reset redirect URLs. Add the Pages preview domain only if you intend to test authentication there.
9. Verify `/`, `/feed`, `/idea/<slug>`, `/admin`, and `/reset` directly on the deployed domain. Cloudflare Pages uses `public/_redirects` for the SPA fallback; Vite copies it into `dist`.

For Direct Upload, build with `npm install` then `npm run build`, and upload the **contents of `dist/`**, not the source folder. Cloudflare Pages Functions are not required by this frontend release. Supabase remains the backend.

`public/_headers` configures response security headers and cache behavior for Cloudflare Pages. Confirm the deployed response headers with browser DevTools or an HTTP header checker; hosting-level behavior can vary by deployment configuration.

Run `supabase/schema.sql` in the Supabase SQL editor for a new project. Existing production projects should compare and apply the schema deliberately rather than blindly resetting data.

## Publishing reports

Create and publish reports through the redesigned admin publishing desk at `/admin`. The editor includes a Myanmar-language business report outline, title and permalink fields, excerpt, formatting shortcuts, preview, structured business facts and draft/publish controls. Article body content is stored as Markdown in `ideas.body_json.md`. The article renderer supports headings, paragraphs, lists, links, blockquotes, and GitHub-flavoured Markdown tables.

A complete report should explain the opportunity, customer, market context, competition, operating model, startup costs, recurring costs, pricing, revenue logic, unit economics, break-even assumptions, validation plan, launch roadmap and risks. Mark estimates and assumptions clearly; do not present projections as guaranteed outcomes.

## Access model

`/feed` and `/idea/:slug` require an active paid pass or administrator account through `ProtectedRoute`. The Supabase `ideas` read policy independently checks `has_pass()` for published records. Do not remove either layer when changing the UI.

Membership payments remain manually reviewed. This release does not add automatic recurring billing.
