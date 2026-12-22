# TREYNER v2 design

Dec 20, 2026. Based on "Fitness app v2: build plan for Claude Code" (the source plan). Where the two differ, this document wins.

Labels: **[Decided]** = Soloxiddin said so. **[Proposed]** = Claude's call, open to change.

## Intent

A guided home-workout app in Uzbek (Latin), Russian and English. You get a workout, the app shows you each exercise, the workout logs itself, and progress updates. Admins change content without code.

[Proposed reading] It is a public product, first for Uzbekistan, that may charge later.

## Goals

- A beginner can do an exercise correctly from the figure, muscle map and short cues alone.
- A workout can be finished and saved with no connection.
- An editor can publish an exercise, workout or challenge without a developer.

## Non-goals for v2.0

Badges, web push, reminders, custom workout builder, share card and food log (all v2.1). AI coach, payments and app-store builds (later).

## It has failed if

- Published exercises have missing, wrong or unreviewed text in any of the three languages.
- A finished workout is lost.
- Any user can give themselves admin or premium.
- Anything from the Leap Fitness app, or any art we lack rights to, ships.

## Approaches considered for launch content

| Approach | Trade-off |
|---|---|
| **About 100 polished exercises; the rest are drafts [Decided]** | Smaller library, but every item is complete and reviewable |
| Publish all 800+ | Larger library; thousands of unreviewed texts, and most need gym equipment |

## Launch content

- About 100 published exercises, mostly bodyweight, with some pull-up bar, dumbbell and band options.
- **RepDB free tier supplies the art [Decided]**, plus English instructions, tips and MET values. It has 747 exercises; with both start and peak frames there are 109 no-equipment, 89 dumbbell, 18 pull-up bar and 23 band exercises.
- Every launch exercise uses RepDB art, so the app has one look. Moves need both frames; still holds need one.
- `free-exercise-db` (897 entries, public domain) supplies extra draft entries only. Workout Guide is not used.
- Both sources are imported as drafts. Entries with the same normalised name become one exercise, and an alias file handles names that differ.
- **Publishing rule, enforced in the database:** an exercise can be published only with art and a *reviewed* translation in uz, ru and en.
- Claude drafts translations. A person who speaks the language marks each one reviewed.

## Architecture

- **App:** one Next.js app (App Router, TypeScript) with Tailwind and shadcn/ui. Uzbek is the default language with no URL prefix, so `/admin` works as written; Russian and English use `/ru` and `/en`.
- **Backend:** Supabase (Postgres, Auth, Storage), with Row Level Security on every table.
- **Saving on the phone first [Proposed]:** from Phase 2 the player writes to browser storage (IndexedDB), then syncs. Each log's id is created on the phone, so sending it twice cannot duplicate it. Guest mode is the same storage without the sync; signing up uploads it.
- **Service worker (Phase 6):** written by hand, no Serwist, because it would be a new package. It keeps whole pages of the library, workouts, lessons and the player with their files, for one account at a time. Personal and admin pages are never kept.

## Security

- `role` lives in `user_roles`; `is_premium` and `disabled` live in `account_flags`. Users can read their own rows and change neither. This replaces the source plan's columns on `profiles`.
- Role checks use `private.has_role(...)` in the database. The UI guard is a convenience, not the protection.
- Editors manage content. Only admins manage users, roles, settings and the audit log.
- Audit triggers exist from Phase 1, so history has no gap. Phase 5 adds the page that shows it.
- Phase 5 adds multi-factor sign-in, checked inside the database role function. Someone with an authenticator must give its code before the database treats them as staff. An admin can ask it of all staff; only one who has just given a code can switch that on, so they cannot lock themselves out.
- Staff never see weight, measurements or calories, because calories are worked out from weight. Everything admins learn about people comes from database functions that leave these out.

## Changes to the data model

| Table | Change |
|---|---|
| `profiles` | Add `days_per_week`, `focus_areas`, `answered_at`; remove `role`, `is_premium` |
| `user_roles`, `account_flags` | New |
| `exercises` | Split primary and secondary muscles; add `met`, `art_source`, `art_frames`, `tempo`, `source`, `source_id` |
| `exercise_translations` | Add `cues` (3), `common_mistake`, `breathing_cue`, `phase_labels`, `review_status` |
| `plans` | Public plans and challenges only |
| `user_plans` | Keeps the days as they were at the start, also for a generated starter plan, so later edits never change them; current day is calculated, not stored |
| `workout_logs` | Id made on the phone; add `local_date` so streaks follow the user's own day |
| `app_settings` | New; one typed row: default rest, feature flags, app texts, whether all staff need a sign-in code |
| `lessons`, `lesson_translations`, `announcements`, `announcement_translations` | New; same review and publishing rules as workouts |
| `active_days` | New; who opened the app on which day, for the dashboard's counts. Readable by its owner only |

Each phase creates only the tables it uses.

## Behaviour rules [Proposed]

- **Calories:** activity value (MET) x body weight x hours, shown as an estimate. Onboarding asks for weight but lets you skip it; the fallback is 70 kg.
- **Streak:** consecutive days with a workout. Rest days in the active plan do not break it.
- **Search:** treats `oʻ`, `o'`, `o‘` and `o’` as the same letter, and likewise for `gʻ`.
- **Language gaps:** the app never shows a blank; it falls back to English.

## Art and muscle map

- Soloxiddin chose RepDB from the sample page on Dec 20, 2026 **[Decided]**.
- The Credits page shows a visible "Exercise data by RepDB (repdb.co)" link, as its licence requires.
- RepDB images and JSON are never committed, even to the private repo. The seed script downloads them and puts the images in a Supabase Storage bucket whose contents cannot be listed.
- RepDB images are never used as input to generative AI (licence term 5). Its `premium-samples/` folder is never used (term 6).
- Frames cross-fade; the samples showed morphing does not work. Frame order is stored per exercise, because "start" is not always the resting position.
- Images keep their light blue background in dark mode.
- Upgrade path: RepDB Standard, with looping animations in the same catalogue ($499 once in the source plan; recheck before buying).
- `<MuscleMap>` wraps `body-muscles` (Apache-2.0). `musclemapjs` is the alternative; it has no package under the name the source plan gives.

## Phases

| Phase | Delivers | Change from the source plan |
|---|---|---|
| 0 | Art samples, then setup | Art samples come first |
| 1 | Data, security, sign-in, admin for exercises and translations | Adds audit triggers and the publishing rule |
| 2 | Library, player, teaching layer, auto-logging, guest mode | Saves on the phone first |
| 3 | Progress | None |
| 4 | Onboarding, plans, challenges | Onboarding asks for weight |
| 5 | Rest of admin, multi-factor sign-in | Badges and push sending move to v2.1; banners stay |
| 6 | Offline pages, install prompt, polish | Push moves to v2.1 |
| 7 | Launch | Includes hosting upgrade |

Each phase ends with lint, type-check and tests, a commit, a 5-line summary, then a stop until "next" **[Decided in the source plan]**.

## Extra dependencies

The source plan fixes the stack and asks for approval of anything extra. Approving this document approves these:

| Package | Use | Phase |
|---|---|---|
| `@supabase/supabase-js`, `@supabase/ssr` | Official Supabase clients | 1 |
| `body-muscles` | Muscle map | 2 |
| `idb` | Small helper for browser storage | 2 |
| `@electric-sql/pglite` (development only) | Runs Postgres inside tests, so security rules are tested without Docker | 1 |

## Needed from Soloxiddin

- Permission to install Node.js 26 LTS from nodejs.org.
- Accounts: GitHub (private repo), Supabase, Vercel. For Google sign-in, a Google Cloud OAuth client; email sign-in works without it.
- Who reviews Uzbek and Russian text (about 100 exercises in each).
- Before launch: a domain, an email-sending service for sign-in mail, and paid hosting if the terms at that time require it.

## Left to the builder

Component structure, styling within the chosen look, and index choices.
