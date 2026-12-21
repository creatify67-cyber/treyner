# TREYNER v2 Phase 5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admins run the whole app from `/admin`: numbers, people, announcements, mini-lessons, settings and history, with a sign-in code for staff.

**Architecture:** The database decides. `private.has_role` also asks for a sign-in code, and everything about other people comes from a few database functions that check the role themselves and leave out weight and anything it can be worked out from. Announcements and lessons are content with the same review and publishing rules as workouts and plans. Settings are one row, cached by the app and refreshed when saved.

**Tech Stack:** As Phase 4, nothing new. Codes use Supabase's own TOTP. The Claude API is called with `fetch`, only when a key is set.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`. Source plan: "Fitness app v2: build plan for Claude Code", Admin panel and Phase 5. Done when "every admin write appears in the audit log and an editor cannot open Users or Settings".

## Global Constraints

- The Phase 4 plan's Global Constraints still hold: three languages through next-intl, `useFormat` for dates and numbers, Row Level Security on every table, `/admin` desktop first, the app 360 px first, 44 px touch targets, no new dependencies.
- **Weight and measurements stay private from staff.** Calories are worked out from weight, so staff never get those either: not on a page, not in the CSV, not from the API.
- Editors manage exercises, workouts, plans, lessons, announcements and translations, and see the dashboard. Only admins open Users, Settings and the audit log.
- Every table staff can write has an audit trigger.
- Never give RepDB images or text to an AI. AI drafts therefore exist only for titles and texts we write: workouts, plans, lessons, announcements. Not exercises.
- Nothing is published, switched on for staff, bought or keyed without the user.

## Decisions

- **Staff code.** A person with a confirmed authenticator must give a code before they count as staff; `app_settings.staff_code_required` asks it of all staff. Until the code is given they are an ordinary user, so the app itself keeps working. The switch ships off.
- **Nobody is locked out:** only an admin who has just given a code can turn the switch on; staff without an authenticator can always add one after signing in; several authenticators are allowed; `npm run admin:reset-code` removes the first admin's with the secret key; one line in the SQL editor turns the switch off.
- **Admins cannot change their own role or disable themselves,** so there is always one left.
- **A disabled account** cannot sign in, and the database refuses its own data. What waits on the phone stays there.
- **Active** means opened the app while signed in, or finished a workout, by the phone's own day. **Retention:** of the people who joined at least N days ago, the share active N or more days after joining. The page says so.
- **Days on the dashboard and times of announcements** are Tashkent time.
- **App texts** are a short list of texts without placeholders, in three languages. Empty means the built-in text.
- **Feature flags:** `lessons` (off until the first lesson is published) and `challenges` (on).

## Changes to the design doc

- New table `active_days` (who opened the app on which day), readable by its owner only. The dashboard shows counts.
- `app_settings` is one typed row, not keys and values.

## Left for later phases

- Push, badges, reminders: v2.1. Uploading exercise pictures, importing CSV: not built. Reading the history of one record from its editor: later.

## Review Focus

1. An admin disables or demotes someone who has `/admin` open: their next save is refused (Task 1, Task 4).
2. The phone with the authenticator is lost (Task 1, Task 4).
3. A name or email that starts with `=` or holds a comma or quote opens safely in a spreadsheet (Task 5).
4. An announcement read and closed stays closed; one scheduled for later or over is not sent to visitors at all (Task 2, Task 8).
5. Settings cannot be read when the database is away: every page still opens, with the built-in texts (Task 7).

## File map

| Path | Responsibility |
|---|---|
| `supabase/migrations/0009_staff_and_settings.sql` | Settings row, staff code, disabled accounts, functions for Users and Audit |
| `supabase/migrations/0010_announcements_lessons.sql` | The two new kinds of content |
| `supabase/migrations/0011_dashboard.sql` | `active_days`, the dashboard's numbers |
| `src/lib/auth/{current-user,require-role,code-actions}.ts`, `src/components/auth/`, `src/app/[locale]/(auth)/{security,sign-in/code}/` | Staff code, disabled accounts |
| `src/lib/users/`, `src/components/admin/user-*.tsx`, `src/app/[locale]/admin/users/` | Users and export |
| `src/lib/audit/`, `src/app/[locale]/admin/audit/` | Audit log |
| `src/lib/settings/`, `src/components/admin/settings-*.tsx`, `src/app/[locale]/admin/settings/`, `src/i18n/request.ts` | Settings, flags, app texts |
| `src/lib/announcements/`, `src/components/announcement-banner.tsx`, `src/app/[locale]/admin/announcements/` | Announcements |
| `src/lib/lessons/`, `src/app/[locale]/admin/lessons/`, `src/app/[locale]/(app)/lessons/`, `data/starter-lessons.json` | Mini-lessons |
| `src/lib/dashboard/`, `src/components/admin/day-bars.tsx`, `src/app/[locale]/admin/page.tsx` | Dashboard |
| `src/lib/ai/` | Draft translations |

---

### Task 1: Staff, users and settings in the database

**Files:** Create `supabase/migrations/0009_staff_and_settings.sql`. Modify `tests/db/setup.ts`. Test: `tests/db/staff.test.ts`, `tests/db/users.test.ts`, `tests/db/settings.test.ts`.

**Interfaces:** Produces
- `app_settings`: one row, `id = 'app'`, `default_rest_seconds` (0-300, 30), `flags` jsonb, `texts` jsonb, `staff_code_required` (false), `updated_at`. Everyone reads it; admins update the first three.
- `set_staff_code_required(required boolean) returns timestamptz`: admin with `aal2` only.
- `my_access() returns table (role app_role, disabled boolean, code text)`; `code` is `ok | needed | setup`.
- `private.has_role` as before, plus the code rule. `private.is_active()`.
- `admin_users(search text, only_role app_role, only_disabled boolean, page integer) returns table (id, email, display_name, role, disabled, joined timestamptz, last_sign_in timestamptz, workouts bigint, last_workout date, total bigint)`, 50 a page.
- `admin_user(target uuid) returns jsonb`: `id, email, displayName, role, disabled, joined, lastSignIn, language, goal, level, daysPerWeek, focusAreas, equipment, workouts, history: { title, localDate, durationSeconds }[]` (newest 100).
- `export_users() returns jsonb`: the list's columns for everyone, and one audit entry with action `export`.
- `admin_audit(only_table text, only_action text, who text, page integer) returns table (id, created_at, actor uuid, actor_email, table_name, row_id, action, before, after, total bigint)`, 50 a page.
- Errors: `own_account` (check_violation) when an admin changes their own role or flags; `code_first` (check_violation) from the switch; `42501` for everyone who may not ask.

- [ ] **Step 1:** Failing tests: staff with a confirmed authenticator and `aal1` are treated as users, with `aal2` as staff; an unconfirmed one changes nothing; with the switch on and no authenticator, `my_access` says `setup`; only an `aal2` admin turns it on, and it is in the audit log; an admin cannot change their own role or flags, nor anybody else's after being demoted; a disabled person's logs, body, plans are refused both ways; editors and users get `42501` from every function; no key or value of `admin_user`, `admin_users`, `export_users` holds weight or calories; staff still read no row of `workout_logs` or `body_metrics`; search finds part of an email in any case; the export is logged; editors cannot change settings; bad settings are refused; nobody can delete the settings row.
- [ ] **Step 2:** `npx vitest run tests/db` FAIL. **Step 3:** Migration. **Step 4:** Pass. **Step 5:** Commit.

### Task 2: Announcements and lessons in the database

**Files:** Create `supabase/migrations/0010_announcements_lessons.sql`. Test: `tests/db/announcements.test.ts`, `tests/db/lessons.test.ts`, `tests/db/audit.test.ts`.

**Interfaces:** Produces
- `announcements` (`audience` in `everyone | members | guests`, `starts_at`, `ends_at` null or later, `status`, `deleted_at`, `updated_at`), `announcement_translations` (`title` 120, `body` 500, review columns).
- View `current_announcements` (`id`, `starts_at`, `texts` jsonb by language: `{ title, body }`): published, started, not over, for this audience.
- `lessons` (`slug`, `position` 0-999, `exercise_id` null, `main_muscles`, `helper_muscles`, `status`, `deleted_at`, `updated_at`), `lesson_translations` (`title` 120, `body` 5000, review columns; a reviewed one needs a body).
- Errors: `announcement_incomplete`, `lesson_incomplete`; a lesson's exercise must be published when the lesson is.

- [ ] **Step 1:** Failing tests: publishing needs three reviewed texts; a changed reviewed text takes it offline; visitors read current ones only, by audience, texts included; users cannot write; an exercise that goes offline leaves its lesson up; every public table that staff may write has an audit trigger, found from the policies themselves. **Step 2:** FAIL. **Step 3:** Migration. **Step 4:** Pass. **Step 5:** Commit.

### Task 3: The dashboard's numbers

**Files:** Create `supabase/migrations/0011_dashboard.sql`. Test: `tests/db/dashboard.test.ts`.

**Interfaces:** Produces
- `active_days` (`user_id`, `day`), `note_visit(day text) returns void`.
- `admin_dashboard(days integer) returns jsonb` for `days` in 7, 30, 90: `{ today, people, newUsers: number[], active: number[], workouts: number[], top: { workoutId, title, titles, count, people }[], retention: { days: 7 | 30, joined, kept }[] }`; the lists run from the oldest day to today.

- [ ] **Step 1:** Failing tests with a small set worked out by hand: a sign-up at 20:00 UTC counts for the next Tashkent day; someone who opens the app and trains counts once; retention for people who joined 6, 7, 29, 30 and 40 days ago; editors may ask, users may not; a day far from today is refused by `note_visit`. **Step 2:** FAIL. **Step 3:** Migration. **Step 4:** Pass. **Step 5:** Commit.
- [ ] **Step 6:** Apply 0009, 0010, 0011 in the Supabase SQL editor, checksum compared; the live site still works.

### Task 4: Staff code, disabled accounts, menu

**Files:** Create `src/lib/auth/code-actions.ts`, `src/components/auth/{code-form,authenticators}.tsx`, `src/app/[locale]/(auth)/{security,sign-in/code}/page.tsx`, `scripts/reset-admin-code.ts`, `tests/e2e/totp.ts`. Modify `current-user.ts`, `require-role.ts`, `actions.ts`, `auth/callback/route.ts`, `account-links.tsx`, `admin/layout.tsx`, `admin-link.tsx`. Test: `tests/totp.test.ts`, `tests/e2e/staff-code.spec.ts`, `tests/e2e/admin-access.spec.ts`.

**Interfaces:** Produces
- `CurrentUser = { id; email; role: AppRole; code: 'ok' | 'needed' | 'setup' }`; `role` is what the database allows now; null for a disabled account.
- `requireRole` sends `needed` to `/sign-in/code?next=…` and `setup` to `/security?next=…`.
- Actions `startAuthenticator()`, `confirmAuthenticator(factorId, code)`, `giveCode(code)`, `removeAuthenticator(factorId)`.

- [ ] **Step 1:** Failing tests: an editor adds an authenticator, signs in again, `/admin` asks for a code, a wrong one is explained, the right one opens the page they wanted; the app works without the code; removing it needs a code session; the script removes it; a disabled person cannot sign in and is told why; an editor's menu has no Users, Settings or Audit log and their addresses say "not found". **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 5: Users

**Files:** Create `src/lib/users/{types,parse,queries,actions,csv}.ts`, `src/components/admin/{user-role-form,user-disable}.tsx`, `src/app/[locale]/admin/users/{page,[id]/page,export/route}.ts(x)`. Test: `tests/users.test.ts`, `tests/e2e/admin-users.spec.ts`.

**Interfaces:** Produces `toCsv(rows: string[][]): string` (BOM, CRLF, quotes doubled, `'` before a cell that starts with `= + - @` tab or return), `setRole(id, role, expected)`, `setDisabled(id, disabled)`.

- [ ] **Step 1:** Failing tests: `toCsv` cases; find by part of an email; open the profile and finished workouts, with no calories in the page source; make an editor, and the audit log has it; disable, and the person is out; one's own account cannot be changed; the CSV has the person and no calories; an editor gets 404 from the list, a person and the export. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 6: Audit log

**Files:** Create `src/lib/audit/{types,changes,queries}.ts`, `src/app/[locale]/admin/audit/page.tsx`. Test: `tests/audit.test.ts`, `tests/e2e/admin-audit.spec.ts`.

**Interfaces:** Produces `changes(before, after): { field; before; after }[]` without `updated_at`, `created_at`; `nameOf(entry): string | null`.

- [ ] **Step 1:** Failing tests: `changes` for insert, update, delete, equal lists; an editor's change shows who, what, when, old and new value; filters by table, action and person keep each other; pages. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 7: Settings

**Files:** Create `src/lib/settings/{types,texts,parse,queries,actions}.ts`, `src/components/admin/{settings-editor,settings-general-form,settings-texts-form,staff-code-switch}.tsx`, `src/app/[locale]/admin/settings/page.tsx`. Modify `src/i18n/request.ts`, `workout-items-form.tsx` and its page, Home, `/plans`, `messages/*`. Test: `tests/settings.test.ts`, `tests/e2e/admin-settings.spec.ts`.

**Interfaces:** Produces
- `appTexts`: `App.description`, `Home.noPlanTitle`, `Home.noPlanText`, `Home.doneToday`, `Home.restTitle`, `Home.promo`, `Player.finished`, `History.empty`, `Progress.startStreak`.
- `getSettings(): Promise<Settings>`: cached for minutes under the tag `settings`; the defaults when the database cannot be read. `Settings = { defaultRestSeconds; flags: { lessons; challenges }; texts: Partial<Record<Locale, Partial<Record<AppText, string>>>> }`.
- `withTexts(messages, texts)`: a copy with the non-empty texts put in.

- [ ] **Step 1:** Failing tests: every app text exists in the messages without placeholders; `{`, `}` and `<` are refused; `withTexts` leaves the original alone; defaults when there are no keys; a changed text shows in the app and comes back when emptied; the default rest fills a new row in the workout builder; challenges off hides them on Home and `/plans`; an editor gets "not found"; the code switch is disabled without a code. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 8: Announcements

**Files:** Create `src/lib/announcements/{types,time,parse,actions,queries}.ts`, `src/components/admin/announcement-{editor,details-form}.tsx`, `src/components/announcement-banner.tsx`, `src/app/[locale]/admin/announcements/{page,[id]/page}.tsx`. Modify `title-text-form.tsx`, `save-problem.ts`, Home. Test: `tests/announcements.test.ts`, `tests/e2e/announcements.spec.ts`.

**Interfaces:** Produces `toTashkent(iso): string` and `fromTashkent(local): string | null` for `datetime-local`; `announcementState(row, now): 'draft' | 'scheduled' | 'showing' | 'over'`.

- [ ] **Step 1:** Failing tests: times both ways; states; an editor writes one for members, publishes, a signed-in person sees it on Home in their language, closes it, and it stays closed after a reload; a guest does not see it; a scheduled one is not shown; a second editor does not overwrite. **Step 2:** FAIL. **Step 3:** Build: one banner at a time, the newest not closed. **Step 4:** Pass. **Step 5:** Commit.

### Task 9: Mini-lessons

**Files:** Create `src/lib/lessons/{types,parse,actions,queries,body}.ts`, `src/components/admin/{lesson-editor,lesson-details-form,exercise-picker}.tsx`, `src/components/lesson-body.tsx`, `src/app/[locale]/admin/lessons/{page,new/page,[id]/page}.tsx`, `src/app/[locale]/(app)/lessons/{page,[slug]/page}.tsx`, `data/starter-lessons.json`. Modify `library-tabs.tsx`, the exercise page, `workout-items-form.tsx`, `scripts/import-texts.ts`. Test: `tests/lessons.test.ts`, `tests/e2e/lessons.spec.ts`, `tests/launch-texts.test.ts`.

**Interfaces:** Produces `lessonBlocks(body): ({ kind: 'text'; text } | { kind: 'list'; items })[]`: a blank line starts a new block, lines that start with `- ` are a list.

- [ ] **Step 1:** Failing tests: blocks; an editor makes a lesson with a figure and muscles and publishes it; a visitor finds it in Library and on the exercise's page, with figure and body map; with the flag off there is no tab and the address says "not found", and the editor is told; four tabs fit 360 px in three languages; the two starter lessons are in three languages with Uzbek letters and arrive as drafts once. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass; run the import twice. **Step 5:** Commit.

### Task 10: Dashboard

**Files:** Create `src/lib/dashboard/{types,queries}.ts`, `src/components/admin/{day-bars,stat}.tsx`. Modify `src/app/[locale]/admin/page.tsx`, `sync-logs.tsx`, `src/lib/logs/actions.ts`. Test: `tests/dashboard.test.ts`, `tests/e2e/dashboard.spec.ts`.

**Interfaces:** Produces `barScale(values: number[]): { ticks: number[]; high: number }`, whole numbers only; `noteVisit(day, owner)`, sent once a day from each phone.

- [ ] **Step 1:** Failing tests: `barScale` for nothing, 1, 7 and 1,234; opening the app counts the person today; finished workouts raise today's figure and list the workout; 7, 30 and 90 days; arrow keys read each day; an editor sees it. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 11: AI drafts, only with a key

**Files:** Create `src/lib/ai/{translate,actions}.ts`. Modify `title-text-form.tsx` and the four editors, `.env.example`. Test: `tests/translate.test.ts`, `tests/e2e/admin-workouts.spec.ts`.

**Interfaces:** Produces `translateText({ from, to, title, text }, key, fetcher = fetch): Promise<{ title; text } | null>`; `draftTranslation(input)` for staff; `aiReady()`.

- [ ] **Step 1:** Failing tests against a stand-in for `fetch`: what is asked, a good answer, a refusal, a cut-off answer, an error; without a key there is no button. **Step 2:** FAIL. **Step 3:** Build: the button fills the form and saves nothing. **Step 4:** Pass. **Step 5:** Commit.

### Phase close

- [ ] Lint, typecheck, `npm test`, `npm run test:e2e` on a fresh production build; the build and shell tests without keys. Expected: all pass.
- [ ] Pictures of every new page, light and dark, 360 px and 1280 px, with `storage/v1` blocked.
- [ ] README; deploy; check the live site; review of the whole branch; 5-line summary.
- [ ] Ask the user about: turning the staff code on, an API key for AI drafts, reviewing the two lessons.
