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

Open http://localhost:3000. No environment variables are needed yet; `.env.example` lists the ones Phase 1 uses.

## Load the exercises

1. Copy `.env.example` to `.env.local` and fill in the Supabase values.
2. Run `npm run repdb:fetch` to download the pictures. They stay out of git.
3. Run `npm run seed`. It is safe to run again: it never changes exercises that are already there.

Database files in `supabase/migrations` are applied in order in the Supabase SQL editor.

## Checks

| Command | What it does |
|---|---|
| `npm run lint` | Code style |
| `npm run typecheck` | Types (after a build or `npx next typegen`) |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the app and tests it in a browser; run `npx playwright install chromium --only-shell` once first |

## Languages

Text lives in `messages/uz.json`, `ru.json` and `en.json`. Tests fail if a key is missing in one of them. Uzbek has no address prefix; Russian is `/ru` and English is `/en`. First-time visitors get their browser's language, or Uzbek if it is not one of the three.
