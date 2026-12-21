# TREYNER v2 Phase 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person opens Progress and sees their streak, totals, a year of activity, the muscles trained in the last 7 days, and their weight and measurements, and every number matches their logs.

**Architecture:** All arithmetic is pure functions over "YYYY-MM-DD" days and log rows. The page sends the account's rows; the browser adds what is still only on the phone and does the sums with the phone's own "today", because the server cannot know the person's time zone. Weight and measurements are saved on the phone first and synced like workouts, one row per day.

**Tech Stack:** As Phase 2, nothing new. The source plan names Recharts and react-activity-calendar; the two charts here are small enough to draw as SVG and HTML in the app, so neither is installed. Phase 5's dashboard can still bring Recharts in.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`. Source plan: "Fitness app v2: build plan for Claude Code", Phase 3. Done when "the numbers match the logs in a test dataset".

## Global Constraints

- The Phase 2 plan's Global Constraints still hold: three languages through next-intl, no hard-coded strings, Row Level Security on every table, mobile first at 360 px, no new dependencies, 44 px touch targets.
- **Streak:** consecutive days with a workout. A day that has not ended yet does not break it: with no workout today, the streak counts up to yesterday. Phase 4 adds rest days of the active plan.
- **Days** are the log's `local_date`, never recomputed from a timestamp.
- **Units:** kg and cm. A decimal comma and a decimal point both work (`72,5` = `72.5`).
- **Weight and measurements are private:** only their owner can read them. Editors and admins cannot.
- **Colours:** magnitude is one hue, light to dark, checked with the dataviz validator in light and dark mode. Every chart has the same facts as text.
- Never lose an entry: it is in IndexedDB before anything is sent.

## Left for later phases

- Rest days that keep a streak alive, and the week strip on Home: Phase 4, with plans.
- Badges: v2.1.

## Review Focus

1. It is past midnight, or the phone is in another time zone than the server: today, the streak and the 7 days follow the phone (Task 2, Task 4).
2. An exercise that was trained is later set back to draft: its muscles still show for the person who did it (Task 1).
3. The same day is edited on two devices, or edited again while the first save is still being sent: the newest edit wins and is not marked as sent too early (Task 1, Task 3).
4. A weight typed with a comma, with spaces, or as nonsense such as `7` or `725`: accepted, trimmed, or refused with a message, never stored wrong (Task 3, Task 5).
5. A guest records weight and signs in to an account that already has an entry for that day: nothing newer is overwritten (Task 1, Task 3).

## File map

| Path | Responsibility |
|---|---|
| `supabase/migrations/0007_progress.sql` | `body_metrics`, `save_body_metric`, `trained_exercises` |
| `src/lib/progress/days.ts`, `stats.ts`, `muscles.ts` | Day arithmetic, streaks, totals, calendar, muscle scores |
| `src/lib/body/` | Types, parsing, merge rules, phone store, sync, actions, queries for weight and measurements |
| `src/lib/logs/` | `muscles` on phone logs; one sync for logs and body entries |
| `src/components/progress/` | Tiles, activity calendar, muscle heat, weight chart, body form and list |
| `src/app/[locale]/(app)/progress/`, `progress/body/` | Pages |

---

### Task 1: Weight, measurements and trained muscles in the database

**Files:** Create `supabase/migrations/0007_progress.sql`. Test: `tests/db/progress.test.ts`.

**Interfaces:** Produces
- `body_metrics` (`user_id`, `date`, `weight_kg` 20-400, `waist_cm`, `chest_cm`, `hips_cm`, `arm_cm`, `thigh_cm` 10-300, `edited_at`), key `(user_id, date)`. A row with no values means the day was cleared.
- `save_body_metric(metric jsonb) returns void`: `{ date, weightKg, waistCm, chestCm, hipsCm, armCm, thighCm, editedAt }`. Keeps whichever edit is newer; `editedAt` in the future counts as now.
- `trained_exercises(since date)` returns `(log_id, local_date, primary_muscles, secondary_muscles)` for the caller's own exercises that were not skipped, also when the exercise is a draft now.

- [ ] **Step 1:** Failing tests: an owner saves and reads; another user, an editor, an admin and a visitor read nothing; a newer edit replaces, an older one does not, a future one counts as now; a bad date (`today`, `2026-13-01`, more than a day ahead) and out-of-range values are refused; clearing keeps the row with no values; `trained_exercises` skips skipped ones, keeps drafts, and never shows another user's.
- [ ] **Step 2:** Run `npx vitest run tests/db/progress.test.ts`. Expected: FAIL, relation does not exist.
- [ ] **Step 3:** Write the migration. **Step 4:** Tests pass. **Step 5:** Commit.

### Task 2: The sums

**Files:** Create `src/lib/progress/days.ts`, `src/lib/progress/stats.ts`, `src/lib/progress/muscles.ts`. Test: `tests/progress.test.ts`.

**Interfaces:** Produces
- `addDays(day: string, count: number): string`, `daysBetween(from: string, to: string): number`, `weekdayOf(day: string): number` (0 = Monday).
- `type DayLog = { id: string; localDate: string; durationSeconds: number; kcal: number }`
- `streaks(days: Iterable<string>, today: string): { current: number; longest: number }`
- `totals(logs: DayLog[]): { workouts: number; seconds: number; kcal: number; activeDays: number }`
- `calendar(logs: DayLog[], today: string, weeks = 53): { day: string; workouts: number; minutes: number; level: 0|1|2|3|4 }[][]` (one array per week, Monday first, last week ends today). Level by minutes: 0 none, 1 under 10, 2 under 20, 3 under 30, 4 from 30.
- `type Trained = { logId: string; localDate: string; main: Muscle[]; helpers: Muscle[] }`
- `muscleScores(trained: Trained[], today: string, days = 7): { muscle: Muscle; score: number; level: 1|2|3|4 }[]`, most first. Main counts 1, helper 0.5. Level: 1 under 2, 2 under 4, 3 under 7, 4 from 7.

- [ ] **Step 1:** Failing tests with a dataset of 14 logs over 6 weeks whose answers are worked out by hand in the test file: streaks with none today, with today, with two workouts in a day, across a year end and a leap day; a log dated tomorrow (flown west) still counts; totals; calendar shape and levels at 9, 10, 19, 20, 29 and 30 minutes; 7 days includes today and the 6 before.
- [ ] **Step 2:** Run. Expected: FAIL, module not found. **Step 3:** Implement. **Step 4:** Pass. **Step 5:** Commit.

### Task 3: Weight and measurements on the phone, and one sync

**Files:** Create `src/lib/body/{types,parse,rules,actions,queries}.ts`, `src/lib/phone-db.ts`, `src/lib/body/store.ts`. Modify `src/lib/logs/{types,store,sync}.ts`, `src/components/player/finish.tsx`. Test: `tests/body.test.ts`.

**Interfaces:** Produces
- `bodyFields = ['weightKg','waistCm','chestCm','hipsCm','armCm','thighCm']`; `type BodyEntry = { date: string; editedAt: string } & Record<BodyField, number | null>`; `type LocalBody = BodyEntry & { owner: string; synced: boolean }`.
- `parseMeasure(field, text): number | null | 'invalid'` (empty is null), `parseBodyEntry(value: unknown): BodyEntry | null`.
- `mergeBody(account: BodyEntry[], phone: LocalBody[]): (BodyEntry & { waiting: boolean })[]`, newest first: an unsent phone entry wins, a sent one only fills a gap, cleared days are left out.
- `adopt(guest: LocalBody, own: LocalBody | undefined, owner: string): LocalBody`: the newer edit.
- Phone database version 2 with a `body` store keyed `[owner, date]`; `saveBody`, `bodyOf`, `markBodySent(owner, date, editedAt)`, `adoptGuestBody(owner)`.
- `uploadBody(entries: unknown, owner: unknown): Promise<{ stored: string[] } | null>`; `listBody(): Promise<BodyEntry[]>`.
- `LocalLog` gains `muscles?: { main: Muscle[]; helpers: Muscle[] }[]`, one per exercise done. It is never uploaded.
- `syncNow(userId)` sends logs and body entries.

- [ ] **Step 1:** Failing tests for parsing (comma, point, spaces, empty, `7`, `725`, `abc`), entry checks, merge and adopt. **Step 2:** Run, FAIL. **Step 3:** Implement. **Step 4:** Pass; Phase 2's log tests and browser tests still pass. **Step 5:** Commit.

### Task 4: The Progress page

**Files:** Create `src/app/[locale]/(app)/progress/page.tsx`, `src/components/progress/{progress-view,activity-calendar,muscle-heat,use-today,use-phone-data}.tsx`. Modify `src/components/{app-nav,muscle-map,history-list}.tsx`, `src/lib/logs/queries.ts`, `src/app/globals.css`, `messages/*.json`. Test: `tests/e2e/progress.spec.ts`.

**Interfaces:** Consumes Tasks 1-3. Produces the `/progress` page; the History tab of the bottom bar becomes Progress, and Progress links to `/history`.

- [ ] **Step 1:** Validate the five heat steps with the dataviz validator in both modes.
- [ ] **Step 2:** Failing browser tests: a user with the test dataset sees the numbers worked out by hand (streak, longest, workouts, time, the count for a given day, the top muscles); a guest who finishes a workout sees 1 workout, a 1-day streak and the muscle trained; an exercise set back to draft keeps its muscles; at 360 px the page does not scroll sideways; dark mode keeps the steps apart.
- [ ] **Step 3:** Build. The calendar is a scrolling grid that opens at today, with a tooltip on tap and focus, a legend, and a list of active days as text. The muscle map shows four steps of one hue with a legend and a ranked list. **Step 4:** Pass. **Step 5:** Commit.

### Task 5: Weight and measurements

**Files:** Create `src/app/[locale]/(app)/progress/body/page.tsx`, `src/components/progress/{body-form,body-list,weight-chart}.tsx`, `src/lib/progress/chart.ts`. Test: `tests/chart.test.ts`, `tests/e2e/body.spec.ts`.

**Interfaces:** `chartScale(points: { day: string; value: number }[], from: string, to: string): { ticks: number[]; low: number; high: number; x(day: string): number; y(value: number): number }` with x and y from 0 to 1 and clean tick values.

- [ ] **Step 1:** Failing tests: clean ticks for 72.4-74.1 and for a single value; days placed by date, not by order. Browser: `72,5` is saved, listed and drawn; editing a day replaces it; removing it empties the day; `7` shows a message and saves nothing; offline it waits and then syncs; a guest's entry moves into the account; a second account on the phone does not see it.
- [ ] **Step 2:** FAIL. **Step 3:** Build: a line for weight (or a chosen measurement) over 3 months, 1 year or all, with the last value labelled, a crosshair on touch and keyboard, and the list of entries as the text version. **Step 4:** Pass. **Step 5:** Commit.

### Task 6: Calories use the person's weight

**Files:** Modify `src/app/[locale]/(player)/workouts/[slug]/play/page.tsx`, `src/components/player/{player,finish}.tsx`, `messages/*.json`. Test: `tests/e2e/body.spec.ts`.

- [ ] **Step 1:** Failing browser test: with 100 kg saved, the finish screen says calories are for 100 kg and the log's kcal is 100/70 of the usual; without a weight it says 70 kg and links to adding it. **Step 2:** FAIL. **Step 3:** Implement: the newest weight, from the account or the phone. **Step 4:** Pass. **Step 5:** Commit.

### Phase close

- [ ] Lint, typecheck, `npm test`, `npm run test:e2e` on a fresh production build. Expected: all pass.
- [ ] Apply `0007_progress.sql` to the Supabase project; README; deploy; check the live site.
- [ ] Final review of the whole branch, 5-line summary, rulings and deferred items.
