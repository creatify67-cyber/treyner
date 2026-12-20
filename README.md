# TREYNER v2

A guided home-workout app in Uzbek, Russian and English.

- Design: `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`
- Plan: `docs/superpowers/plans/2026-12-20-treyner-v2-phase-0-1.md`

## Run it

Needs Node.js 26.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The app opens without any keys, but signing in and the admin pages need Supabase.

## Environment variables

Run `npm run keys` and paste each value when asked, or copy `.env.example` to `.env.local` and fill it in. `.env.local` is never committed.

| Variable | Where to find it | Used by |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, Project Settings, API | The app and scripts |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase, Project Settings, API Keys (`sb_publishable_…`) | The app |
| `SUPABASE_SECRET_KEY` | The same page (`sb_secret_…`) | Scripts and browser tests on your computer only. It skips every access rule, so never add it to Vercel |
| `FIRST_ADMIN_EMAIL` | Your own email | `npm run admin:create` |
| `NEXT_PUBLIC_GOOGLE_SIGNIN` | `true` once Google is set up in Supabase | Shows the Google button |

On Vercel the app needs only the two or three that start with `NEXT_PUBLIC_`.

## Set up Supabase

1. Run the files in `supabase/migrations` in order in the SQL editor.
2. In Authentication, URL Configuration, set the Site URL to the live address. Add `http://localhost:3000/auth/callback**` and `https://<live address>/auth/callback**` to the redirect URLs. Links in emails do not work without this.
   Supabase's built-in email only reaches members of your Supabase team. Before real people sign up, connect an email service under Authentication, Emails, SMTP Settings.
3. Run `npm run repdb:fetch` to download the pictures. They stay out of git.
4. Run `npm run seed`. It is safe to run again: it never changes exercises that are already there.

## Create the first admin

1. Put your email in `FIRST_ADMIN_EMAIL` in `.env.local`.
2. Sign up in the app with that email and open the link you are sent.
3. Run `npm run admin:create`.

The admin pages are at `/admin`. Editors and admins can open them; everyone else sees "not found".

## Checks

| Command | What it does |
|---|---|
| `npm run lint` | Code style |
| `npm run typecheck` | Types (after a build or `npx next typegen`) |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the app and tests it in a browser; run `npx playwright install chromium --only-shell` once first. Tests that need accounts are skipped without the Supabase keys. With them, they add their own test accounts and exercises to that project and remove them again |

## Languages

Text lives in `messages/uz.json`, `ru.json` and `en.json`. Tests fail if a key is missing in one of them. Uzbek has no address prefix; Russian is `/ru` and English is `/en`. First-time visitors get their browser's language, or Uzbek if it is not one of the three.
