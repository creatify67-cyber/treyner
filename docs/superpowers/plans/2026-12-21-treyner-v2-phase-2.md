# TREYNER v2 Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person opens the library, picks a workout, plays it step by step, and the finished workout is saved on the phone first, then in their account, and shows in their history.

**Architecture:** Workouts are rows built in `/admin` from published exercises. Public pages read published content with a cookie-less Supabase client inside `'use cache'`, so they are fast and the same for everyone. The player is a pure state machine wrapped by one client screen. Finished workouts go to IndexedDB with an id made on the phone, then sync through one database function that ignores repeats.

**Tech Stack:** As Phase 1, plus `body-muscles` 1.0.0 (Apache-2.0, muscle map) and `idb` 8.0.4 (ISC, IndexedDB helper), both approved in the spec.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`. Source plan: "Fitness app v2: build plan for Claude Code", Phase 2.

## Global Constraints

- Everything in the Phase 0-1 plan's Global Constraints still holds: three languages through next-intl, no hard-coded strings, Row Level Security on every table, mobile first at 360 px, `/admin` desktop first, no secrets in git, no new dependencies.
- The app never shows a blank where text is missing; it falls back to English. Published content always has reviewed text in all three languages, so the fallback is for UI gaps only.
- Calories: MET x body weight (kg) x active hours, shown as an estimate. Weight is 70 kg until Phase 4 asks for it. An exercise with no MET counts as 4.
- A finished workout is never lost: it is written to IndexedDB before anything is sent.
- `local_date` is the phone's own calendar day when the workout started.
- Keep `body-muscles`' NOTICE: the Credits page names it.
- Nothing from the Leap Fitness app. All exercise text is written from scratch; RepDB text is never given to an AI as input.
- Stop at the end of the phase: lint, type-check, tests, commit, 5-line summary.

## Left for later phases

- Mini-lessons (`lessons` tables) move to Phase 5 with the rest of admin content; Phase 2 teaches through the learn card, captions, muscle explorer and recap.
- Slow-motion, replay and mirror buttons on the figure: Phase 6 polish.
- Workout cover images: Phase 5 (image upload); until then a workout shows its first exercise's effort frame.

## Review Focus

1. A workout is finished with no connection: it shows in history at once, marked as waiting, and syncs when the connection returns (Task 7).
2. Two accounts use the same phone: the second never sees or uploads the first one's workouts (Task 7).
3. A guest finishes a workout, then signs up: the workout moves into the new account once, not twice (Task 7).
4. An editor sets an exercise back to draft while a published workout uses it: the workout leaves the library too (Task 1).
5. The phone sleeps or the tab is hidden mid-exercise: the timer does not jump or freeze when it comes back (Task 5).

## File map

| Path | Responsibility |
|---|---|
| `supabase/migrations/0006_workouts_and_logs.sql` | Workouts, items, texts, logs, catalog view, save function |
| `src/lib/workouts/` | Types, queries, admin actions, duration |
| `src/lib/content/` | Cached, cookie-less reads of published content |
| `src/lib/player/` | Pure player state machine, calories, local date |
| `src/lib/logs/` | IndexedDB store, sync, ownership rules |
| `src/components/muscle-map.tsx`, `src/lib/muscle-map.ts` | `<MuscleMap>` and our muscle names to `body-muscles` regions |
| `src/app/[locale]/(app)/workouts/`, `exercises/`, `history/` | User pages |
| `src/app/[locale]/admin/workouts/` | Workout builder |
| `data/launch-texts/`, `data/starter-workouts.json` | Original exercise text drafts and starter workouts |

---

### Task 1: Workouts and logs in the database

**Files:** Create `supabase/migrations/0006_workouts_and_logs.sql`. Test: `tests/db/workouts.test.ts`, `tests/db/logs.test.ts`.

**Interfaces:** Produces
- Tables `workouts` (`slug`, `level`, `goal` in `build-muscle | lose-weight | stay-fit | mobility`, `body_area` in `full-body | upper | lower | core`, `status`, `deleted_at`, `updated_at`), `workout_translations` (`title`, `description`, `review_status`), `workout_items` (`position`, `exercise_id`, exactly one of `reps` 1-100 or `seconds` 5-600, `rest_seconds` 0-300).
- `workout_logs` (`id` from the phone, `user_id` default `auth.uid()`, `workout_id` nullable, `title` snapshot, `started_at`, `local_date`, `duration_seconds`, `kcal`) and `exercise_logs` (`workout_log_id`, `position`, `exercise_id`, `reps_done`, `seconds_done`, `skipped`).
- View `workout_catalog` (security invoker): published workouts with `duration_seconds` (each item's seconds, or reps x the exercise's tempo, plus its rest, except after the last item), `equipment` (union of the exercises'), `primary_muscles` (union).
- `public.save_workout_log(log jsonb) returns boolean`: inserts the log and its exercise logs in one go for `auth.uid()`; `true` when new, `false` when the id already exists.
- Error `workout_incomplete` when publishing without items, with an unpublished exercise, or without three reviewed texts.

- [ ] **Step 1:** Write failing tests.

```ts
test('visitors see published workouts, their items and reviewed text, and nothing else')
test('publishing needs items, published exercises and three reviewed texts')   // raises workout_incomplete
test('setting an exercise back to draft takes its published workouts offline')
test('users cannot write workouts; editors can')
test('the catalog adds up duration from seconds, reps x tempo and rest')       // 30 s + 15 rest + 30 s + 15 rest + 10 reps x 4 s (last rest not counted) = 130
test('a user saves their own log once, even when it is sent twice')            // true, then false; one row
test('a user can neither read nor write another user\'s logs')
test('a log cannot be saved for someone else by setting user_id')
test('visitors cannot save logs')
test('editing a workout lands in the audit log')
```

- [ ] **Step 2:** Run `npx vitest run tests/db`. Expected: FAIL (tables missing).
- [ ] **Step 3:** Write the migration. Reuse `private.has_role`, `private.touch_updated_at`, `private.write_audit`, `public.content_status`, `public.review_status`, `public.app_language`. Logs have no update or delete policy. `save_workout_log` is `security invoker` and granted to `authenticated` only.
- [ ] **Step 4:** Run. Expected: PASS. Apply to Supabase, checking the SQL's fingerprint as in Phase 1. Commit.

### Task 2: Muscle map

**Files:** Create `src/lib/muscle-map.ts`, `src/components/muscle-map.tsx`. Modify the Credits page and `ATTRIBUTION.md`. Test: `tests/muscle-map.test.ts`.

**Interfaces:** Produces
- `regionsFor(muscle: Muscle): string[]` and `bodyState(main: Muscle[], helpers: Muscle[]): BodyState` (main 8, helpers 3).
- `<MuscleMap main helpers pulse? onSelect? />`: front and back side by side; `pulse` makes the main muscles throb; `onSelect(muscle)` makes it a picker. It has a text list of the muscles for screen readers.

- [ ] **Step 1:** Failing tests: every one of our 24 muscles maps to at least one region that exists in `FRONT_MUSCLES` or `BACK_MUSCLES`; a region belongs to one muscle only; `bodyState(['chest'], ['triceps'])` gives chest 8 and triceps 3; a muscle in both lists counts as main.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `BodyChart` is created in an effect and destroyed on unmount.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 3: Workout builder in admin

**Files:** Create `src/lib/workouts/{types,queries,actions,parse}.ts`, `src/app/[locale]/admin/workouts/page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `src/components/admin/workout-editor.tsx`. Modify the admin menu. Test: `tests/workouts.test.ts`, `tests/e2e/admin-workouts.spec.ts`.

**Interfaces:** Consumes `requireRole`, `useSave`, `SaveResult`. Produces `createWorkout(input): Promise<{ id } | SaveResult>`, `saveWorkout(input, expectedUpdatedAt)`, `saveWorkoutText(input, expectedUpdatedAt | null)`, `saveWorkoutItems(workoutId, items, expectedUpdatedAt)` (replaces the whole list in one database call), `setWorkoutPublished(id, published)`.

- [ ] **Step 1:** Failing tests: `parseWorkoutItems` refuses an item with both reps and seconds, with neither, with seconds 4 or 601, more than 40 items, and an id that is not a uuid; `workoutDuration` matches the catalog example (130 s).

```ts
// e2e
test('editor builds a workout from search results, reorders it, publishes it, and a visitor sees it')
test('publishing a workout with a draft exercise is refused and explained')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Editor tabs: Details (slug, level, goal, body area), Exercises (search published exercises, add, move up or down, remove, reps or seconds, rest), Uzbek, Russian, English (title, description, reviewed). Saves keep typed text on failure and refuse stale versions, as in Phase 1.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 4: Library, exercise pages and muscle explorer

**Files:** Create `src/lib/content/{client,workouts,exercises}.ts`, `src/app/[locale]/(app)/workouts/page.tsx`, `workouts/[slug]/page.tsx`, `exercises/page.tsx`, `exercises/[slug]/page.tsx`, `src/components/learn-card.tsx`. Modify `(app)/page.tsx` (links to Library, Exercises, History) and the admin publish actions (refresh the cached content). Test: `tests/content.test.ts`, `tests/e2e/library.spec.ts`.

**Interfaces:** Produces `listWorkouts(locale, filters)`, `getWorkout(locale, slug)`, `listPublicExercises(locale, filters)`, `getPublicExercise(locale, slug)`; `<LearnCard exercise />` (figure loop, muscle map, 3 cues, common mistake, breathing, steps).

- [ ] **Step 1:** Failing tests: `durationBand` puts 600 s in `short`, 601 s in `medium`, 1201 s in `long`; filters from the address ignore unknown values.

```ts
// e2e
test('library filters by body area, level, duration and equipment, and search finds qo\'l')
test('exercise page teaches: figure, muscles, three cues, mistake and breathing')
test('tapping a muscle on the map lists its exercises and workouts')
test('drafts never appear on public pages')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Public reads use a Supabase client with no cookies inside `'use cache'` with a content tag; admin publish and save actions refresh that tag. Read the Next.js guides on `use cache`, `cacheTag` and tag refreshing in `node_modules/next/dist/docs/` first.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 5: Player engine

**Files:** Create `src/lib/player/{machine,kcal,local-date}.ts`. Test: `tests/player.test.ts`.

**Interfaces:** Produces
- `buildSteps(items: PlayerItem[]): Step[]`: get ready (5 s), then each exercise followed by its rest, with no rest after the last.
- `reduce(state: PlayerState, event: PlayerEvent): PlayerState`, events `tick(now)`, `pause(now)`, `resume(now)`, `done(now)`, `skip(now)`, `back(now)`, `addRest(now)` (+20 s). Time comes from `now` (a clock reading), never from counting ticks.
- `beepsDue(prev, next): ('count' | 'go')[]`: count at 3, 2 and 1 seconds left; go when an exercise starts.
- `summary(state, weightKg = 70): { durationSeconds, activeSeconds, kcal, exercises: ExerciseResult[] }`.
- `estimateKcal(met: number | null, weightKg: number, seconds: number): number`.
- `localDate(date: Date): string` in `YYYY-MM-DD` for the phone's time zone.

- [ ] **Step 1:** Failing tests.

```ts
test('steps: get ready, exercise, rest, exercise, and no rest at the end')
test('a timed exercise ends by itself and the rest starts')
test('a reps exercise waits for done')
test('pause stops the clock; resume continues from the same second')
test('a long gap between ticks finishes the step instead of freezing')  // phone woke up
test('+20 s adds to the current rest only')
test('skip marks the exercise skipped; back returns to the previous exercise')
test('beeps at 3, 2, 1 and on start, once each')
test('summary counts active time and calories; skipped exercises count nothing')
test('kcal: MET 8, 70 kg, 30 min is 280; unknown MET counts as 4')
test('local date follows the phone, not UTC')                            // 00:30 in Tashkent is still that day
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement as pure functions.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 6: Player screen

**Files:** Create `src/app/[locale]/(app)/workouts/[slug]/play/page.tsx`, `src/components/player/{player,exercise-step,rest-step,finish}.tsx`, `src/lib/player/{wake-lock,beeper}.ts`. Test: `tests/e2e/player.spec.ts` (screen parts).

**Interfaces:** Consumes Tasks 2, 4 and 5. Produces the finished `WorkoutLog` for Task 7.

- [ ] **Step 1:** Failing e2e tests.

```ts
test('player: countdown, done for reps, rest with +20 s, pause, skip and back')
test('a first-time exercise shows its learn card first; the second time it does not')
test('captions follow the movement and the main muscles pulse during the effort')
test('finish screen shows time, calories and a map of the muscles trained')
test('the player fits a 360 px screen and every button is at least 44 px')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** One exercise per screen with `<FrameLoop>` at the exercise's tempo, caption from `phase_labels` by phase, big countdown or rep target, buttons pause, back, skip, done. Screen stays awake while playing (`navigator.wakeLock`, re-taken when the tab returns). Beeps through Web Audio after the first tap; a mute switch. Leaving mid-workout asks first.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 7: Saving, syncing, guest mode and history

**Files:** Create `src/lib/logs/{store,sync,owner}.ts`, `src/lib/logs/actions.ts`, `src/app/[locale]/(app)/history/page.tsx`, `src/components/history-list.tsx`. Test: `tests/logs.test.ts`, `tests/e2e/player.spec.ts` (saving parts).

**Interfaces:** Produces
- `saveLocal(log: WorkoutLog, owner: string)`: `owner` is the user id or `guest`.
- `logsToUpload(logs: LocalLog[], userId: string): LocalLog[]`: unsynced logs of this user, plus guest logs, which then belong to this user.
- `syncNow()`: uploads through `save_workout_log`, marks each synced, retries when back online.
- History: this account's logs from the server merged with unsynced local ones, newest first; a log waiting to sync is marked.

- [ ] **Step 1:** Failing tests.

```ts
test('guest logs are adopted by the first account that signs in, and only by it')
test('another account\'s unsynced logs are never uploaded')
test('a log already synced is not sent again')
// e2e: the phase's "done when"
test('user finishes a workout and it shows in history, also after a reload')
test('a workout finished offline shows as waiting, then syncs when back online')
test('a guest\'s workout moves into the account after sign-in, once')
test('a second account on the same phone sees none of the first one\'s workouts')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** IndexedDB database `treyner`, stores `logs` (by id, index by owner) and `seen` (exercises whose learn card was shown). Sync runs after each finish, on page load, and on the `online` event.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 8: Launch texts and starter workouts

Content, not code: the library stays empty until texts are reviewed.

**Files:** Create `data/launch-texts/{uz,ru,en}.json` (for each of the 100 launch exercises: name, 3 cues, common mistake, breathing, 3 movement labels, steps), `data/starter-workouts.json` (6 workouts: full body, upper, lower, core, mobility, and one with a pull-up bar or dumbbells), `scripts/import-texts.ts`. Test: `tests/launch-texts.test.ts`.

- [ ] **Step 1:** Failing tests: every launch slug has complete text in all three languages; Uzbek uses `ʻ` (U+02BB) in `oʻ` and `gʻ`; no cue is longer than 80 characters; every starter workout uses launch exercises only and lasts 8 to 30 minutes.
- [ ] **Step 2:** Write the text from scratch, without RepDB's text. Import as drafts: the script never overwrites text an editor changed or reviewed, and never publishes anything.
- [ ] **Step 3:** Run the tests and the import twice (second run changes nothing). Commit.

### Phase close

- [ ] Run lint, typecheck, `npm test`, `npm run test:e2e`. Expected: all pass.
- [ ] Update the README (new pages, IndexedDB, how texts get reviewed and published), deploy, and check the live site.
- [ ] 5-line summary, rulings and deferred items.
