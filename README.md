# TREYNER v2

A guided home-workout app in Uzbek, Russian and English.

- Design: `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`
- Plans: `docs/superpowers/plans/`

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
5. Run `npm run texts`. It adds our own texts for the 100 launch exercises in three languages, plus six starter workouts and two 30-day challenges, all as drafts. It is safe to run again: it keeps anything a person changed or reviewed, and it never publishes.

## Create the first admin

1. Put your email in `FIRST_ADMIN_EMAIL` in `.env.local`.
2. Sign up in the app with that email and open the link you are sent.
3. Run `npm run admin:create`.

The admin pages are at `/admin`. Editors and admins can open them; everyone else sees "not found".

## What is in the app

| Page | What it does |
|---|---|
| `/` | Today: the workout of the day, the week, the streak and the challenge |
| `/start` | A few questions that make a four-week plan |
| `/my-plan` | Every day of the plan and the challenge someone follows |
| `/plans`, `/plans/<name>` | Public plans and challenges, and one of them to join |
| `/profile` | Answers, language, theme, account and credits |
| `/workouts`, `/workouts/<name>` | The workout library with search and filters, and one workout |
| `/workouts/<name>/play` | The player: countdown, movement, captions, rest, beeps, finish screen |
| `/exercises`, `/exercises/<name>` | The exercise library, the muscle map, and how to do one exercise |
| `/progress` | Streak, totals, a year of activity, the muscles trained in the last 7 days, and the newest weight |
| `/progress/body` | Weight and measurements: chart, form and list |
| `/history` | Finished workouts |
| `/admin/workouts` | The workout builder |
| `/admin/plans` | Plans and challenges, day by day |

Visitors only see what is published.

## Review and publish

Texts from `npm run texts` are drafts, so the library is empty until someone checks them.

1. In `/admin/exercises`, open an exercise, read each language, correct it, and mark it as reviewed.
2. When all three languages are reviewed, publish the exercise.
3. In `/admin/workouts`, do the same for a workout. It can be published once all its exercises are.
4. In `/admin/plans`, do the same for a plan or challenge. It can be published once all its workouts are. The featured challenge is offered on Home.

Changing a reviewed text makes it a draft again. An exercise that goes back to draft takes the workouts that use it offline too.

## Finished workouts

The phone saves a finished workout first, in the browser's own storage (IndexedDB, database `treyner`), and then sends it to the account. Without a connection it waits and is sent when the phone is online again. Guests' workouts stay on the phone and move into the first account that signs in there. Other accounts on the same phone never see them.

## Plans

- The starter plan comes from simple rules in `src/lib/plans/starter.ts`: only workouts the person has the equipment and level for, those that fit the goal and focus first, and a change of workout from day to day. The same answers give the same plan.
- A plan someone follows is their own copy, made on the day they start. Changing or withdrawing a public plan does not change the days of people already in it.
- Days are calendar days from the start. A day is done when its own workout was finished on that day.
- A rest day keeps a streak going but does not add to it.
- If a workout of a plan goes offline, Home says so for that day and offers another.

## Progress

- A streak is consecutive days with a workout. A day that is not over does not break it.
- Days are the phone's own days, so a workout at 23:50 counts for that day wherever the server is.
- Weight and measurements are saved like workouts: on the phone first, then in the account. There is one entry a day, and the newest edit wins. Only the person can read them; editors and admins cannot.
- Calories use the newest weight, or 70 kg until there is one.
- `tests/progress-dataset.ts` holds 14 workouts with answers worked out by hand. The unit tests and the browser tests both check against it.

Show dates, numbers and lists with `useFormat` from `src/i18n/format.ts`, not with `Intl`: Chrome has no Uzbek data.

## Checks

| Command | What it does |
|---|---|
| `npm run lint` | Code style |
| `npm run typecheck` | Types (after a build or `npx next typegen`) |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the app and tests it in a browser; run `npx playwright install chromium --only-shell` once first. Tests that need accounts are skipped without the Supabase keys. With them, they add their own test accounts and exercises to that project and remove them again |

## Languages

Text lives in `messages/uz.json`, `ru.json` and `en.json`. Tests fail if a key is missing in one of them. Uzbek has no address prefix; Russian is `/ru` and English is `/en`. First-time visitors get their browser's language, or Uzbek if it is not one of the three.
