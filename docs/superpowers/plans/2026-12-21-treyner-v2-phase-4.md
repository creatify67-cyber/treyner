# TREYNER v2 Phase 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new person answers a few questions, gets a four-week plan, and Home shows today's workout; editors build plans and 30-day challenges day by day, and people join them.

**Architecture:** A plan a person follows is one record made on the phone: a start day and the list of days as they were when it began. It is saved in IndexedDB and synced like a workout, so guests, offline use and a later edit by an editor all work. Which day it is, what was done and which days are rest are pure functions over that record and the logs. Public plans and challenges are content, with the same review and publishing rules as workouts.

**Tech Stack:** As Phase 3, nothing new.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`. Source plan: "Fitness app v2: build plan for Claude Code", Phase 4. Done when "a new user gets a plan after onboarding and Home shows today's workout".

## Global Constraints

- The Phase 3 plan's Global Constraints still hold: three languages through next-intl, `useFormat` for dates and numbers, Row Level Security on every table, mobile first at 360 px, `/admin` desktop first, 44 px touch targets, no new dependencies, saved on the phone before anything is sent.
- **Starter plan:** simple rules, no AI, the same answers give the same plan. Four weeks. Day 1 is always a workout.
- **Streak:** consecutive days with a workout. A rest day in the plan the person was following does not break it and does not add to it.
- **Days are calendar days** from the start day, in the phone's time zone. The current day is worked out, not stored.
- Weight in onboarding can be skipped.
- Never publish content without a person's say.

## Changes to the design doc

- `user_plans` holds the days as they were at the start, so `plans` needs no `owner_id`. An editor who changes or withdraws a challenge does not change the days of people already in it, and their streaks stay as they were.
- `profiles` gains `answered_at`, so the newer answers win between phones.
- Navigation becomes Home, Library, Progress, Profile. Library has three tabs: workouts, plans, exercises.

## Left for later phases

- Badge for a finished challenge: v2.1. Mini-lessons, announcements banner on Home: Phase 5. Reminders: v2.1.

## Review Focus

1. A guest answers the questions, then signs in to an account that already follows a plan: one plan is current, nothing is lost (Task 3, Task 5).
2. A workout in someone's plan is taken offline: Home says so and offers another, and never shows a dead link (Task 6).
3. Midnight passes, or the plan's last day is over: Home moves on by itself (Task 2, Task 6).
4. No published workout fits the person's equipment and level: they still get a clear answer, not an empty plan (Task 2, Task 5).
5. An editor shortens a published challenge or replaces a day while people follow it (Task 1, Task 4).

## File map

| Path | Responsibility |
|---|---|
| `supabase/migrations/0008_plans.sql` | Plans, days, texts, `user_plans`, `answered_at`, save functions |
| `src/lib/plans/types.ts`, `starter.ts`, `schedule.ts` | Types; the starter-plan rules; current plan, day states, rest days, week |
| `src/lib/plans/parse.ts`, `store.ts`, `user-actions.ts`, `user-queries.ts` | What people follow: checks, phone storage, saving, loading |
| `src/lib/plans/admin-*.ts`, `src/components/admin/plan-*.tsx`, `src/app/[locale]/admin/plans/` | Editors: list, builder, publishing |
| `src/app/[locale]/(start)/start/`, `src/components/onboarding/` | The questions and the result |
| `src/app/[locale]/(app)/{page,plans,my-plan,profile}`, `src/components/plans/`, `src/components/home/` | Home, library of plans, a plan's calendar, profile |
| `data/starter-plans.json` | Two 30-day challenges in three languages, imported as drafts |

---

### Task 1: Plans in the database

**Files:** Create `supabase/migrations/0008_plans.sql`. Test: `tests/db/plans.test.ts`.

**Interfaces:** Produces
- `plans` (`slug`, `kind` in `plan | challenge`, `level`, `featured`, `status`, `deleted_at`, `updated_at`), `plan_translations` (as `workout_translations`), `plan_days` (`plan_id`, `day` 1-90, `workout_id` or null for rest).
- `replace_plan_days(plan uuid, expected timestamptz, days uuid[]) returns timestamptz`: as `replace_workout_items`; writes only the days that change.
- `user_plans` (`id` from the phone, `user_id`, `kind`, `plan_id` nullable, `titles` jsonb, `start_date`, `days uuid[]` 1-90, `ended_on`, `edited_at`).
- `save_user_plan(plan jsonb) returns void`, `save_answers(answers jsonb) returns void`: the newer edit wins; a time ahead of now counts as now.

- [ ] **Step 1:** Failing tests: publishing needs three reviewed texts, at least one workout, no gap in the days and only published workouts; changing a reviewed text or adding a draft workout takes it offline; a workout going offline does not; visitors read published plans only; users cannot write plans; `user_plans` and answers are the owner's only; newer edit wins; bad input is refused; every staff write is in the audit log with a readable row name.
- [ ] **Step 2:** FAIL. **Step 3:** Migration. **Step 4:** Pass. **Step 5:** Commit.

### Task 2: The rules

**Files:** Create `src/lib/plans/{types,starter,schedule}.ts`. Modify `src/lib/progress/stats.ts`. Test: `tests/plans.test.ts`, `tests/progress.test.ts`.

**Interfaces:** Produces
- `type Answers = { goal: Goal; level: Level; daysPerWeek: number; focusAreas: BodyArea[]; equipment: string[] }`
- `type UserPlan = { id: string; kind: 'plan' | 'challenge'; planId: string | null; titles: Partial<Record<Locale, string>>; startDate: string; days: (string | null)[]; endedOn: string | null; editedAt: string }`
- `starterPlan(answers, workouts): (string | null)[]`, 28 days, or `[]` when nothing fits. Only workouts whose equipment the person has and whose level is not above theirs; if none has a low enough level, the easiest that fit. Points: goal 3, focus area 2 (whole body 1), own level 1, minus 2 for each time already used and 2 for the same body area as the day before; never the same workout twice in a row when there is another.
- `trainingDays(perWeek: number): number[]`: offsets in the week, first always 0.
- `currentPlan(plans, kind, today)`: the newest one not ended whose last day is less than 7 days ago.
- `planStatus(plan, logs, today)`: `{ day, length, over, states: ('done'|'missed'|'today'|'rest'|'upcoming')[], workoutId, doneToday, doneCount, next }`. A day is done when its own workout was finished on that date.
- `restDays(plans): Set<string>`: a date is rest when at least one plan covered it and every plan covering it rests. A plan stops covering when it ended or a newer one of its kind began.
- `week(plans, logs, today)`: Monday to Sunday, each `done | planned | missed | rest | none`.
- `streaks(days, today, rest?: ReadonlySet<string>)`.

- [ ] **Step 1:** Failing tests with hand-made cases for each rule, including: seven days a week, a beginner with only advanced workouts published, no workouts, one workout; a plan on its last day, the day after, a week after; two plans at once; a streak over rest days, broken by a missed training day, and rest after the last workout. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** Pass; Phase 3's dataset answers do not change without plans. **Step 5:** Commit.

### Task 3: Plans and answers on the phone, and in the sync

**Files:** Create `src/lib/plans/{parse,store,user-actions,user-queries}.ts`. Modify `src/lib/phone-db.ts` (version 3), `src/lib/logs/sync.ts`, `src/lib/logs/queries.ts`, `src/lib/progress/stats.ts` (`DayLog.workoutId`), the Progress page. Test: `tests/plans.test.ts`, `tests/e2e/plans.spec.ts`.

**Interfaces:** Produces
- `LocalPlan = UserPlan & { owner; synced }`, `LocalAnswers = SavedAnswers & { owner; synced }`.
- `savePlan`, `plansOf(owner)`, `markPlanSent`, `saveAnswers`, `answersOf(owner)`, `markAnswersSent`, `adoptGuestPlans(owner)`.
- `startPlan(owner, plans, start: Omit<UserPlan,'id'|'editedAt'|'endedOn'>)`: ends the current one of that kind, saves the new one, syncs.
- `mergeByEdit(account, phone, key)` shared by body entries and plans.

- [ ] **Step 1:** Failing tests for parsing and merging. **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** Pass, and the body and history browser tests still pass. **Step 5:** Commit.

### Task 4: The plan builder

**Files:** Create `src/lib/plans/admin-{parse,actions,queries}.ts`, `src/components/admin/{plan-editor,plan-days-form,plan-details-form,plan-fields,new-plan-form,editor-tabs}.tsx`, `src/app/[locale]/admin/plans/{page,new/page,[id]/page}.tsx`. Modify `workout-text-form.tsx` (its save becomes a prop), `workout-editor.tsx`, `admin/layout.tsx`. Test: `tests/e2e/admin-plans.spec.ts`.

- [ ] **Step 1:** Failing browser test: an editor makes a 30-day challenge, sets days 1-7, copies the first week to the rest, writes three texts, marks it featured, publishes it, and a visitor sees it; changing the length keeps the days that remain; a second editor's save is not overwritten; a normal user gets "not found". **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass; workout builder tests still pass. **Step 5:** Commit.

### Task 5: Questions, starter plan and Profile

**Files:** Create `src/app/[locale]/(start)/start/page.tsx`, `src/components/onboarding/{onboarding,question}.tsx`, `src/app/[locale]/(app)/profile/page.tsx`, `src/components/profile-answers.tsx`. Modify `app-nav.tsx`, `messages/*`. Test: `tests/e2e/onboarding.spec.ts`, `tests/e2e/shell.spec.ts`.

- [ ] **Step 1:** Failing browser tests: a guest answers, sees the first week, starts, and Home shows today's workout; the same after signing up, with the plan and answers in the account; weight can be skipped, and is not asked when known; Back keeps answers; doing it again starts from the last answers and replaces the plan; everything works with the keyboard and at 360 px. **Step 2:** FAIL. **Step 3:** Build: one question a screen, then the plan's first week. Profile holds the answers, language, theme, account and credits. **Step 4:** Pass. **Step 5:** Commit.

### Task 6: Home, plans and challenges

**Files:** Create `src/components/home/*`, `src/components/plans/*`, `src/app/[locale]/(app)/{plans,plans/[slug],my-plan}/page.tsx`, `src/components/library-tabs.tsx`. Modify Home, `src/lib/content/{queries,types}.ts`, workouts and exercises pages. Test: `tests/e2e/plans.spec.ts`.

- [ ] **Step 1:** Failing browser tests: join a challenge, Home shows "Day 1 of 30", finish its workout, Home says done and the week strip shows it; a rest day; a missed day; a workout taken offline; after the last day; stop and undo; joining another ends the first; a rest day keeps the streak on Progress. **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 7: Two challenges as drafts

**Files:** Create `data/starter-plans.json`. Modify `scripts/import-texts.ts`. Test: `tests/launch-texts.test.ts`.

- [ ] **Step 1:** Failing test: 30 days, known workouts, three languages, Uzbek letters. **Step 2:** FAIL. **Step 3:** Write them; the script adds them as drafts once. **Step 4:** Pass; run the script twice. **Step 5:** Commit.

### Phase close

- [ ] Lint, typecheck, `npm test`, `npm run test:e2e` on a fresh production build. Expected: all pass.
- [ ] README; deploy; check the live site; final review; 5-line summary.
