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
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare, Turnstile (the public site key) | The check against bots on the email forms. Empty: no check |
| `TELEGRAM_BOT_TOKEN`, `SIGN_IN_KEY` | `npm run bot:setup` asks for the first and makes the second | The Telegram bot. The token is kept on Vercel only |
| `ANTHROPIC_API_KEY` | Optional. Claude Console, API keys | AI draft translations in the admin pages. Each draft costs a little; without the key the button is not shown |

On Vercel the app needs only those that start with `NEXT_PUBLIC_`, the two of the bot, and `ANTHROPIC_API_KEY` if you want AI drafts there.

## Set up Supabase

1. Run the files in `supabase/migrations` in order in the SQL editor.
2. In Authentication, URL Configuration, set the Site URL to the live address. Add `http://localhost:3000/auth/callback**` and `https://<live address>/auth/callback**` to the redirect URLs. Links in emails do not work without this.
   Supabase's built-in email only reaches members of your Supabase team. Before real people sign up, connect an email service under Authentication, Emails, SMTP Settings.
3. Run `npm run repdb:fetch` to download the pictures. They stay out of git.
4. Run `npm run seed`. It is safe to run again: it never changes exercises that are already there.
5. Run `npm run texts`. It adds our own texts for the 100 launch exercises in three languages, plus six starter workouts, two 30-day challenges and two mini-lessons, all as drafts. It is safe to run again: it keeps anything a person changed or reviewed, and it never publishes.

## Signing in

| Way | Where it is set up | How to switch it off |
|---|---|---|
| Telegram | `npm run bot:setup`, release the site, `npm run bot:provider`. The bot and the channel are named in `src/lib/telegram/config.ts`; the bot has to be an administrator of the channel | Settings in the admin pages hides the button and refuses codes; disabling `custom:telegram-bot` in Supabase, Authentication, Sign In / Providers closes the way itself |
| Google | Google Cloud, Google Auth Platform; Supabase, the same page, Google | The same two places |
| Email, for accounts that exist | Supabase, Email | Supabase, Email. This also shuts out everybody who has no other way in |
| New accounts with email | Settings in the admin pages, off by default | The same switch |
| Sign in with Treyner | Supabase, Authentication, OAuth Server, path `/connect`; `npm run app:register` for each app | Supabase, OAuth Server for all apps; OAuth Apps for one |

- The first sign-in makes the account, and `/welcome` asks for consent before anything else opens. The database saves nothing for somebody who has not agreed to the text in force. Accounts that never agreed are deleted after 7 days.
- With Telegram, our bot sends a code. The page `/sign-in/telegram` keeps a secret in a cookie and links to the bot with its hash; the bot asks people to follow the channel, then sends six digits that work for five minutes, once, in that browser only. The site checks the code and signs a note for Supabase, which looks up the site's public key at `/api/telegram`. When Telegram cannot say who follows the channel, the bot sends the code anyway.
- `SIGN_IN_KEY` can sign in as anybody who uses Telegram here. If it leaks: remove it from `.env.local`, then run `npm run bot:setup` and release the site.
- To ask everybody again after a change of the policy: change `PRIVACY_VERSION` in `src/lib/privacy/policy.ts` and `private.privacy_version()` in a new migration. A test compares them.
- Passwords are reset with a code of six digits. In Supabase, Authentication, Emails, Reset password, the text has to contain `{{ .Token }}` and no link; the free plan allows changing it only with your own SMTP.
- Another app's token can call one function, `my_training`. Every table has a rule "not for other apps", and every function that runs with database rights checks it. `tests/db/apps.test.ts` fails when a new table or function forgets. Such an app can still read the name, username, picture and email of the account from Supabase itself; the Allow screen says so.
- Supabase makes no authenticator for an account without an email, so staff who came with Telegram add Google first.

## Test on this computer

```bash
npm run db:start
npm run test:e2e:local
```

The first starts a copy of Supabase here, without Docker. The second builds the app and runs the browser tests against that copy. Tests refuse to run against any other project. `npm run local -- next dev -p 3100` opens the app with the copy; `tests/e2e/stand-in.ts` plays Telegram and Google there (`node tests/e2e/stand-in.ts`).

## Create the first admin

1. Put your email in `FIRST_ADMIN_EMAIL` in `.env.local`.
2. Sign up in the app with that email and open the link you are sent.
3. Run `npm run admin:create`.

The admin pages are at `/admin`. Editors and admins can open them; everyone else sees "not found".

| Role | What they can do |
|---|---|
| Editor | Dashboard, exercises, workouts, plans, mini-lessons, announcements, translations |
| Admin | All of that, plus users, settings and the audit log |

The database enforces this, not only the menu. Admins make other people editors or admins under Users. Nobody can change their own role or disable themselves, so one admin always remains.

## Sign-in codes

Staff can protect the admin pages with a code from an authenticator app on their phone.

1. Each person adds their own under Sign-in codes (`/security`). From then on the admin pages, and the database, ask that person for a code after the password. The app itself does not.
2. Add a second authenticator on another device, in case the phone is lost.
3. To ask every editor and admin for a code, an admin who signed in with one switches it on in Settings, Sign-in codes. Staff without an authenticator are then taken to the page that adds one. It is off until you do this.

If a phone is lost:

- `npm run admin:reset-code` removes the authenticators of `FIRST_ADMIN_EMAIL`. For somebody else: `npm run admin:reset-code -- their@email`.
- If nothing else works, run one of these in the Supabase SQL editor. To stop asking everyone: `update app_settings set staff_code_required = false where id = 'app';` To remove one person's authenticators: `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their@email');`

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
| `/lessons`, `/lessons/<name>` | Mini-lessons, once they are switched on in Settings |
| `/progress` | Streak, totals, a year of activity, the muscles trained in the last 7 days, and the newest weight |
| `/progress/body` | Weight and measurements: chart, form and list |
| `/history` | Finished workouts |
| `/offline` | Shown in place of a page that cannot load: the workouts kept on this phone |
| `/privacy` | The privacy policy. A draft until `approved` is set in `src/lib/privacy/policy.ts` |
| `/welcome` | The question about the privacy policy and age, after the first sign-in and after a change |
| `/connect` | Another app asks to sign in with Treyner; without a request, the older code for Three Stops |
| `/security`, `/sign-in/code` | Authenticators of staff, and the page that asks for a code |
| `/admin` | Dashboard: accounts, daily active people, workouts, retention, top workouts |
| `/admin/exercises`, `/admin/translations` | Exercises, and what is not translated yet |
| `/admin/workouts` | The workout builder |
| `/admin/plans` | Plans and challenges, day by day |
| `/admin/lessons` | Mini-lessons: text, a moving figure, a body map |
| `/admin/announcements` | Messages at the top of Home: who sees them, from when, until when |
| `/admin/users` | Find people, see their profile and workouts, change roles, disable, export CSV |
| `/admin/settings` | Default rest, parts of the app on or off, app texts, sign-in codes |
| `/admin/audit` | Who changed what, and when |

Visitors only see what is published.

## Review and publish

Texts from `npm run texts` are drafts, so the library is empty until someone checks them.

1. In `/admin/exercises`, open an exercise, read each language, correct it, and mark it as reviewed.
2. When all three languages are reviewed, publish the exercise.
3. In `/admin/workouts`, do the same for a workout. It can be published once all its exercises are.
4. In `/admin/plans`, do the same for a plan or challenge. It can be published once all its workouts are. The featured challenge is offered on Home.

5. In `/admin/lessons`, do the same for a mini-lesson, then switch Mini-lessons on in Settings.

Changing a reviewed text makes it a draft again. An exercise that goes back to draft takes the workouts that use it offline too.

## Finished workouts

The phone saves a finished workout first, in the browser's own storage (IndexedDB, database `treyner`), and then sends it to the account. Without a connection it waits and is sent when the phone is online again. If sending fails, the open page tries again after 2, 5, 15, 30 and 60 seconds; after that, the next page does. Guests' workouts stay on the phone and move into the first account that signs in there. Other accounts on the same phone never see them.

## Without a connection

`public/sw.js` is a small service worker, written by hand. It runs in production builds only, not with `npm run dev`.

- Workouts, plans, exercises, mini-lessons and the player open again once they were opened with a connection. Opening a workout also keeps its player and pictures. Every other page shows `/offline`.
- The network comes first. A kept page shows only when the network fails, answers with a server error, or is silent for 5 seconds.
- Admin pages, sign-in and pages about a person (Home, Progress, History, My plan, Profile) are never kept.
- Kept pages belong to one account. `src/proxy.ts` names the account in the `x-treyner-account` header; a page of another account, signing in and signing out all empty the list first.
- Each build registers `/sw.js?v=<build>`, so a release replaces the old worker, takes the kept pages again and deletes files they no longer use.
- To switch it off for everybody, publish a `public/sw.js` that calls `self.registration.unregister()` and deletes the caches whose names start with `treyner-`.

## On the home screen

- The manifest is `src/app/[locale]/manifest.webmanifest/route.ts`, one for each language with the same `id`.
- The app starts at `/?app=<language>`. `src/proxy.ts` opens the language chosen last, which a cookie remembers for a year, or else the one the app was installed in.
- Changing the language loads the page afresh, because Safari installs the app with the manifest a page came with.
- Home offers to install the app only after a first finished workout, and never again once somebody closes the card. Profile always has the button or the steps, also for iPhone.
- `node scripts/make-icons.ts` draws the icons again after a change to the drawing in that file.
- On an iPhone the installed app has its own storage, apart from Safari: people sign in once more, and workouts done without an account stay in Safari.

## Plans

- The starter plan comes from simple rules in `src/lib/plans/starter.ts`: only workouts the person has the equipment and level for, those that fit the goal and focus first, and a change of workout from day to day. The same answers give the same plan.
- A plan someone follows is their own copy, made on the day they start. Changing or withdrawing a public plan does not change the days of people already in it.
- Days are calendar days from the start. A day is done when its own workout was finished on that day.
- A rest day keeps a streak going but does not add to it.
- If a workout of a plan goes offline, Home says so for that day and offers another.

## What staff can see about people

Admins see an email, the answers, and which workouts were finished when. Weight, measurements and calories are private: calories are worked out from weight, so they would give it away. Staff have no access to those tables at all, only to database functions that leave them out. Every CSV export is written to the audit log.

A disabled account cannot sign in, and the database refuses its data. Nothing is deleted; enabling it brings everything back.

## Consent and leaving

- Signing up needs a tick for age and the privacy policy. The database keeps the version agreed to and the time in `consents`.
- After a change of meaning in the policy, change `PRIVACY_VERSION` in `src/lib/privacy/policy.ts`. Asking existing people again is not built yet.
- People delete their own account on Profile. It removes the account and every row that names it, at once. Staff have to be made ordinary users first.
- What is left before opening to the public: `docs/launch.md`.

## Dashboard

- A person is active on a day when they opened the app while signed in, or finished a workout. People without an account are not counted.
- 7-day retention: of the people who joined at least 7 days ago, the share active 7 or more days after joining. The same for 30.
- Sign-ups are counted by the day in Tashkent, visits and workouts by the person's own day.

## Settings

Settings are one row in the database, kept by the app for a minute at a time. Saving in the admin pages refreshes them at once on the server that saved; other servers follow within a few minutes. If they cannot be read, the app uses its built-in settings and texts.

To let admins change another text, add its key to `src/lib/settings/texts.ts` and a name for it under `AppText` in the three message files. Only texts without `{placeholders}`.

## AI drafts

With `ANTHROPIC_API_KEY` set, the text forms of workouts, plans, mini-lessons and announcements offer a draft translation from Claude. It only fills the form: a person reads, corrects and saves it. Exercises have no such button on purpose, because RepDB's licence does not allow its texts as input to an AI.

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
| `npm run test:e2e` | Builds the app and tests it in a browser; run `npx playwright install chromium --only-shell` once first. Tests that need accounts are skipped without the Supabase keys. With them, they add their own test accounts and exercises to that project and remove them again. Tests in `tests/e2e/shared` change settings the whole app uses, so they run last; alone: `npx playwright test --project=shared --no-deps`. The service worker is off in all tests except `offline.spec.ts` and `install.spec.ts`. `accessibility.spec.ts` checks every page with axe, in both themes |

## Languages

Text lives in `messages/uz.json`, `ru.json` and `en.json`. Tests fail if a key is missing in one of them. Uzbek has no address prefix; Russian is `/ru` and English is `/en`. First-time visitors get their browser's language, or Uzbek if it is not one of the three.
