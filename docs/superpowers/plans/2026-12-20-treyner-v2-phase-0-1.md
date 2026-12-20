# TREYNER v2 Phase 0-1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pick the exercise look, then ship a trilingual app shell with secure accounts and an admin area that edits exercises and translations.

**Architecture:** One Next.js app with Supabase behind it. Security lives in Postgres policies and is tested in-process with PGlite. Exercise data is imported by pure functions called from a seed script.

**Tech Stack:** Node.js 26 LTS, Next.js 16, TypeScript, Tailwind CSS, shadcn/ui, next-intl, Supabase, Vitest, Playwright, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`

## Global Constraints

- Languages: `uz` (Latin, default, no URL prefix), `ru`, `en`.
- All user-facing text, including admin, goes through next-intl. No hard-coded strings.
- Row Level Security on every table. Admin checks live in the database.
- User app is mobile first at 360 px. `/admin` is desktop first.
- Secrets only in `.env.local`; `.env.example` stays current; keys are never committed.
- No dependencies beyond the source plan's stack and the spec's "Extra dependencies" table.
- Before reusing a repo, read its LICENSE and report what was taken. No AGPL code. Nothing from the Leap Fitness app.
- RepDB images and JSON are never committed, in any repo. `premium-samples/` is never used. The app shows "Exercise data by RepDB (repdb.co)".
- Stop after Phase 0 and again after Phase 1: lint, type-check, tests, commit, 5-line summary, wait for "next".

## Review Focus

1. A signed-in user calls the database directly to make themselves admin or premium: rejected (Task 4).
2. An editor searches `qo'l` and the name is stored as `qoʻl`: it is found (Task 7).
3. The seed script runs again after an editor changed a name: the edit survives (Task 5).
4. Two editors save the same exercise: the second sees a conflict, not a silent overwrite (Task 7).
5. A reviewed translation is edited afterwards: it returns to draft, and a published exercise never shows unreviewed text (Task 4).

## File map

| Path | Responsibility |
|---|---|
| `spikes/art/` | Throwaway art comparison page |
| `src/i18n/`, `messages/{uz,ru,en}.json` | Languages |
| `src/proxy.ts` | Language routing and session refresh |
| `src/app/[locale]/(app)/`, `src/app/[locale]/admin/` | User app and admin |
| `src/lib/supabase/` | Browser and server clients |
| `src/lib/auth/` | Current user and role |
| `src/lib/exercises/` | Types, search, queries, save actions |
| `src/lib/import/` | Pure import functions |
| `scripts/` | Seed and first-admin commands |
| `supabase/migrations/` | Schema and policies |
| `tests/db/`, `tests/e2e/` | Database and browser tests |

---

# Phase 0

### Task 1: Art sample page

Needs no Node.js and no accounts. Throwaway: no tests.

**Files:** Create `.gitignore`, `spikes/art/build.py`, `spikes/art/README.md`; generated `spikes/art/index.html` and `spikes/art/assets/` are git-ignored.

**Interfaces:** Produces the chosen art source, animation style and muscle map, recorded in the spec.

- [x] **Step 1:** `git init`; ignore `node_modules`, `.next`, `.env*` except `.env.example`, `spikes/art/index.html`, `spikes/art/assets/`, `**/repdb/`.
- [x] **Step 2:** `build.py` downloads, for the 10 exercises below, Workout Guide SVGs, RepDB free-tier images (`repdb-free.zip` from cdn.repdb.co), `free-exercise-db` photos, the `body-muscles` npm package, and the `musclemapjs` repo screenshots. It records each LICENSE in `README.md`.

  Workout Guide slugs: `push-up`, `bodyweight-squat`, `plank`, `forward-lunge`, `burpee`, `crunch`, `mountain-climber`, `glute-bridge`, `jumping-jack`, `bench-dip`. Other sources use the closest match, and the page says when it is not exact.
- [x] **Step 3:** Generate one page: a row per exercise, a column per source, frames cross-fading at 2 s down, 1 s hold, 1 s up. Controls: light/dark, slow motion, mirror. Below it, `body-muscles` front and back highlighting push-up muscles, beside the `musclemapjs` screenshots.
- [x] **Step 4:** Try path morphing on `push-up`; include it only if the frames line up.
- [x] **Step 5:** Open the page in the browser; confirm every image loads and all controls work at 360 px and desktop width.
- [x] **Step 6:** Show Soloxiddin. **Stop for their choice**, then record it in the spec and commit.

### Task 2: App shell with three languages

**Files:** Create the Next.js project files, `src/i18n/routing.ts`, `src/i18n/request.ts`, `src/proxy.ts`, `messages/*.json`, `src/app/[locale]/layout.tsx`, `src/app/[locale]/(app)/page.tsx`, `src/components/language-switcher.tsx`, `src/components/theme-toggle.tsx`, `.env.example`, `README.md`, `.github/workflows/ci.yml`. Test: `tests/messages.test.ts`, `tests/e2e/shell.spec.ts`.

**Interfaces:** Produces `routing` with `locales: ['uz','ru','en']`, `defaultLocale: 'uz'`, `localePrefix: 'as-needed'`; `type Locale = 'uz' | 'ru' | 'en'`; scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`.

- [x] **Step 1:** Install Node.js 26 LTS from nodejs.org (only with Soloxiddin's permission), then scaffold Next.js, Tailwind, shadcn/ui, next-intl, Vitest and Playwright. Expected: `npm run build` succeeds.
- [x] **Step 2:** Write failing tests.

```ts
// tests/messages.test.ts
test.each(['ru', 'en'])('%s has exactly the uz keys', (l) => {
  expect(flatKeys(load(l))).toEqual(flatKeys(load('uz')))
})
test.each(['uz', 'ru', 'en'])('%s has no empty text', (l) => {
  expect(flatValues(load(l)).filter((v) => v.trim() === '')).toEqual([])
})
// tests/e2e/shell.spec.ts, viewport 360 x 740
test('switcher changes language and survives reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'uz')
  await page.getByTestId('language-switcher').selectOption('ru')
  await expect(page).toHaveURL(/\/ru$/)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
})
```

- [x] **Step 3:** Run `npm test` and `npm run test:e2e`. Expected: FAIL.
- [x] **Step 4:** Implement the shell, switcher and a light/dark/system toggle. Home is an empty titled page.
- [x] **Step 5:** Run both again. Expected: PASS, with no horizontal scroll at 360 px.
- [x] **Step 6:** CI runs lint, typecheck, test, build and test:e2e on every push. Commit.

### Task 3: Put it online

**Files:** Modify `README.md`, `.env.example`.

- [ ] **Step 1:** Soloxiddin creates or signs in to GitHub, Supabase and Vercel, makes a private repo and a development Supabase project, and puts keys in `.env.local` and Vercel. Claude never handles the passwords or keys.
- [ ] **Step 2:** Set `.env.example` names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `FIRST_ADMIN_EMAIL`, `NEXT_PUBLIC_GOOGLE_SIGNIN`.
- [ ] **Step 3:** With Soloxiddin's OK, push and connect the repo to Vercel. Expected: CI is green, and the live URL opens in all three languages.
- [ ] **Step 4:** Phase 0 summary. **Stop for "next".**

---

# Phase 1

### Task 4: Schema and security rules

**Files:** Create `supabase/migrations/0001_accounts.sql`, `0002_exercises.sql`, `0003_audit.sql`, `tests/db/setup.ts`. Test: `tests/db/accounts.test.ts`, `tests/db/exercises.test.ts`, `tests/db/audit.test.ts`.

**Interfaces:** Produces
- Tables `profiles`, `user_roles(user_id, role)`, `account_flags(user_id, is_premium, disabled)`, `exercises`, `exercise_translations`, `audit_log`, with the columns in the spec plus `updated_at` on content tables.
- Enums `app_role` (`user`,`editor`,`admin`), `content_status` (`draft`,`published`), `review_status` (`draft`,`reviewed`), `app_language` (`uz`,`ru`,`en`).
- `private.has_role(allowed app_role[]) returns boolean`: security definer, empty `search_path`, false for disabled accounts.
- Test helper `createTestDb(): Promise<{ as(userId: string | null, fn: (db) => Promise<T>): Promise<T>; makeUser(role): Promise<string>; admin: Db }>`.

Rules:
- A trigger on `auth.users` creates the profile, a `user` role and default flags.
- Signed-out visitors and users read only published, non-deleted exercises and their reviewed translations. Editors and admins read and write all.
- Only admins change roles and flags. No one updates or deletes `audit_log`.
- No hard deletes on exercises; set `deleted_at`.
- Changing a translation's text sets it to `draft` unless the same update marks it `reviewed`.
- Publishing requires at least one art frame and three reviewed translations, each with a name, 3 cues, a common mistake and a breathing cue. If a translation of a published exercise returns to draft, the exercise returns to draft too.

- [x] **Step 1:** Write `setup.ts`: PGlite with stand-ins for Supabase's `anon`, `authenticated` and `service_role` roles, `auth.users` and `auth.uid()`, then apply every migration in order.
- [x] **Step 2:** Write failing tests with these names, each asserting the stated result.

```ts
// accounts
test('user cannot change own role')            // role is still 'user'
test('user cannot set own is_premium')         // still false
test('user cannot read another profile')       // 0 rows
test('editor cannot change any role')          // unchanged
test('admin can make an editor')               // role = 'editor'
test('disabled editor loses write access')     // write rejected
test('every public table has row security on') // pg_class.relrowsecurity all true
// exercises
test('signed-out visitor sees only published') // draft and deleted absent
test('user cannot insert or update exercises')
test('publish fails with two reviewed languages')
test('publish fails without art')
test('publish succeeds when complete')
test('editing a reviewed translation returns both it and the exercise to draft')
// audit
test('editor update is logged with actor, before and after')
test('editor cannot read audit_log')
test('admin cannot delete from audit_log')
```

- [x] **Step 3:** Run `npm test -- tests/db`. Expected: FAIL.
- [x] **Step 4:** Write the migrations with explicit grants.
- [x] **Step 5:** Run again. Expected: PASS. Commit.
- [ ] **Step 6:** Apply to the development Supabase project with Soloxiddin's OK, and run Supabase's security advisor. Expected: no errors.

### Task 5: Exercise import

**Files:** Create `data/free-exercise-db.json`, `data/exercise-aliases.json`, `data/launch-exercises.json` (slugs only), `ATTRIBUTION.md`, `src/lib/import/{types,normalize,merge,validate}.ts`, `scripts/fetch-repdb.ts` (writes to git-ignored `data/repdb/`), `scripts/seed-exercises.ts`, `src/app/[locale]/(app)/credits/page.tsx`, `supabase/migrations/0004_art_bucket.sql`. Test: `tests/import.test.ts`, `tests/db/seed.test.ts`. Tests use small invented fixtures, so CI never needs RepDB files.

**Interfaces:** Produces
- `normalizeName(name: string): string`
- `mergeSources(repDb: RepDbExercise[], freeDb: FreeDbExercise[], aliases: Record<string, string>): ImportedExercise[]`: RepDB wins for every field it has
- `validateImport(items: ImportedExercise[], launch: string[]): string[]`, a list of problems; the seed script stops if it is not empty
- `seedExercises(db: SeedDb, items: ImportedExercise[]): Promise<{ inserted: number; skipped: number }>`
- `launch-exercises.json`: about 100 slugs, approved by Soloxiddin.

- [ ] **Step 1:** Write failing tests.

```ts
expect(normalizeName('Push-Ups')).toBe(normalizeName('push up'))
expect(mergeSources([repPushUp], [freePushUp], {})).toHaveLength(1)
expect(mergeSources([repPushUp], [freePushUp], {})[0].source).toBe('repdb')
expect(mergeSources([repBridge], [freeButtLift], { 'glute-bridge': 'Butt_Lift_Bridge' })).toHaveLength(1)
expect(merged.every((e) => e.status === 'draft')).toBe(true)
test('validateImport reports duplicate slugs')
test('validateImport reports fewer than 800 exercises')
test('validateImport reports a launch slug that is missing')
test('validateImport reports a launch move with one frame, but accepts a one-frame hold')
// tests/db/seed.test.ts
test('second run inserts nothing and keeps an edited Uzbek name')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Existing `(source, source_id)` pairs are skipped. `npm run repdb:fetch` downloads the free ZIP and extracts only `free.json` and `images/flat/`. The seed script uploads frames to the `exercise-art` bucket: readable by address, not listable, writable by editors and admins. Draft-only photos load in admin from a pinned `free-exercise-db` commit.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Show Soloxiddin the launch list for approval. Commit.
- [ ] **Step 6:** Run `npm run seed` against development twice. Expected: 800+ inserted, then 0.

### Task 6: Sign-in and role guard

**Files:** Create `src/lib/supabase/{browser,server}.ts`, `src/lib/auth/{current-user,require-role}.ts`, `src/app/[locale]/(auth)/sign-in/page.tsx`, `src/app/auth/callback/route.ts`, `scripts/make-first-admin.ts`; modify `src/proxy.ts`. Test: `tests/auth.test.ts`, `tests/e2e/admin-access.spec.ts`.

**Interfaces:** Produces
- `getCurrentUser(): Promise<{ id: string; email: string; role: AppRole } | null>`, which verifies the session with Supabase.
- `requireRole(allowed: AppRole[]): Promise<CurrentUser>`: sends signed-out visitors to sign-in and returns 404 for the wrong role.
- `safeNextPath(value: string | null): string`
- `npm run admin:create`, which promotes the already registered `FIRST_ADMIN_EMAIL`.

- [ ] **Step 1:** Write failing tests.

```ts
expect(safeNextPath('/admin')).toBe('/admin')
expect(safeNextPath('https://evil.test')).toBe('/')
expect(safeNextPath('//evil.test')).toBe('/')
expect(safeNextPath(null)).toBe('/')
// e2e
test('signed-out visitor to /admin lands on sign-in')
test('normal user gets 404 on /admin, /ru/admin and /en/admin')
test('editor opens /admin')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement email and password with confirmation, password reset, sign-out, and a Google button shown only when `NEXT_PUBLIC_GOOGLE_SIGNIN=true`. Browser tests create their own test users in the development project and remove only those.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 7: Admin exercises

**Files:** Create `src/app/[locale]/admin/layout.tsx`, `admin/exercises/page.tsx`, `admin/exercises/[id]/page.tsx`, `src/lib/exercises/{types,search,queries,actions}.ts`. Test: `tests/search.test.ts`, `tests/db/exercise-actions.test.ts`, `tests/e2e/admin-exercises.spec.ts`.

**Interfaces:** Consumes `requireRole`. Produces
- `searchKey(text: string): string`
- `listExercises(f: { q?: string; status?: ContentStatus; equipment?: string; muscle?: string; launchOnly?: boolean; page: number }): Promise<{ rows: ExerciseRow[]; total: number }>`
- `saveExercise(input: ExerciseInput, expectedUpdatedAt: string): Promise<SaveResult>`
- `saveTranslation(input: TranslationInput, expectedUpdatedAt: string | null): Promise<SaveResult>`
- `type SaveResult = { ok: true; updatedAt: string } | { ok: false; reason: 'conflict' | 'incomplete' | 'forbidden' | 'invalid' }`

- [ ] **Step 1:** Write failing tests.

```ts
for (const v of ["qo'l", 'qo‘l', 'qo’l', 'QOʻL']) expect(searchKey(v)).toBe(searchKey('qoʻl'))
test('stale expectedUpdatedAt returns conflict and changes nothing')
test('publishing an incomplete exercise returns incomplete')
// e2e
test('admin sees 800+ exercises, edits an Uzbek name, reloads and still sees it')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the sidebar shell, a paged table (50 rows) and an editor with tabs: Details, Muscles, Art (source, frame order, tempo, live loop) and uz/ru/en text. Failed saves keep what was typed and explain why. Port layout ideas from shadcn-admin (MIT) and record them in `ATTRIBUTION.md`. The live body-map preview arrives with `<MuscleMap>` in Phase 2; JSON/CSV import and image upload arrive in Phase 5.
- [ ] **Step 4:** Run. Expected: PASS. Commit.

### Task 8: Translations page

**Files:** Create `src/app/[locale]/admin/translations/page.tsx`, `src/lib/exercises/translation-status.ts`; modify `README.md`. Test: `tests/translation-status.test.ts`, `tests/e2e/translations.spec.ts`.

**Interfaces:** Consumes `saveTranslation`, `listExercises`. Produces `translationStatus(t: ExerciseTranslation | null): 'missing' | 'incomplete' | 'needs-review' | 'reviewed'`.

- [ ] **Step 1:** Write failing tests.

```ts
expect(translationStatus(null)).toBe('missing')
expect(translationStatus({ ...full, cues: ['a', 'b'] })).toBe('incomplete')
expect(translationStatus({ ...full, review_status: 'draft' })).toBe('needs-review')
expect(translationStatus({ ...full, review_status: 'reviewed' })).toBe('reviewed')
// e2e
test('editor filters missing Uzbek, fills it, marks it reviewed, and it leaves the list')
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the list with language and status filters, launch exercises shown by default, and progress such as "37 of 100 reviewed". English text sits beside the field being translated. The AI-translate button is Phase 5.
- [ ] **Step 4:** Run lint, typecheck, test, build and test:e2e. Expected: all PASS.
- [ ] **Step 5:** Finish the README: how to run, env vars, how to create the first admin. Commit, give the Phase 1 summary, and **stop for "next".**
