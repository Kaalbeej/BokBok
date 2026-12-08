# BondhuGhor — বন্ধুঘর

A standalone Bengali-first community app. It lives in its own directory and does not change BokBok's existing app files.

## Stack and local setup

- Vite builds the web app/PWA; Vercel is the deployment target.
- Supabase provides authentication and database services. Browser code may use only public/publishable credentials; never put a service-role key or database password in this directory.
- WordPress is intended for separate project-information/landing-page content and is not required to run this app.
- GitHub is used for source hosting, not as an application runtime dependency.

```sh
npm install
cp .env.example .env.local
npm run dev
```

Vite binds to `0.0.0.0` for preview compatibility. Configure the Supabase URL and publishable key as Vite environment variables for the target environment.

## Verification

Verified for this source snapshot:

- `node --check src/main.js`
- `npm run build`

The build confirms that Vite can compile the local source. It does not verify live Supabase permissions, authentication or member flows, browser rendering, production deployment, mobile layout, accessibility, or social-crawler previews. There is no automated test script in `package.json` yet. Check provider dashboards and run authorized browser/service QA before release; this README intentionally does not make claims about current remote deployment or database state.

## Visual direction

The UI uses warm paper/sepia surfaces, soft clay-style controls, Bengali-friendly headings, responsive cards, visible focus treatments, reduced-motion support, and a persistent Sepia/Night theme toggle. The implementation adapts reusable visual ideas to the app's own markup; it does not use Blogger XML or Blogger-specific selectors.

## Implemented app scope

These describe source-level features, not independently verified live-service behavior:

- Email/password signup, login, logout, email-confirmation callback, password reset, and display-name editing.
- A public, read-only Global feed for logged-out visitors; signed-in limited members can see feeds assigned by an admin; approved members can see all active community feeds.
- Text posts, comments, emoji reactions, and current-feed search.
- Full-access requests and admin approve/reject tools; admins can create selected feeds and grant/revoke limited-member access.
- Approved members can create/join group chat rooms and start one-to-one chats. Messages refresh by polling every 12 seconds; Supabase Realtime delivery is not assumed to be active.
- Approved members can create events and update their RSVP; creators/admins can remove events.
- In-app activity notifications for comments, reactions, chat messages, and RSVP changes. Browser push delivery is not wired.
- An installable PWA shell. Media upload, chat read receipts, moderation/reporting, push delivery, and offline data are later work.

## Database source and access review

SQL files in `supabase/migrations/` describe the intended schema and access-policy changes. Their presence here does **not** establish that a remote Supabase project has applied them. Before applying anything, compare the target project's migration history with these files and review the resulting RLS policies, grants, and functions. Do not assume remote state from this repository.

`supabase/admin-bootstrap.sql` is a one-time guarded first-admin script with a placeholder email. Review it before use, replace the placeholder only for the intended confirmed account, and run it only when no admin already exists. It deliberately refuses to promote a second admin. Never commit a service-role key, database password, or account credentials.
