# TREYNER v2 Phase 6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pages opened before also open without a connection, the app can be added to a phone's home screen, and the main pages pass an accessibility and a speed check.

**Architecture:** A small service worker written by hand (`public/sw.js`). It asks the network first and keeps whole HTML documents of the library, workouts, lessons and the player, each together with every file it needs. It keeps no React Server Component answers: when one fails, Next.js loads the page as a document, and that document is saved. The server names the account of each page in a header, and a different account empties the saved pages.

**Tech Stack:** As Phase 5, nothing new. `axe-core` is used in browser tests; it is already installed as part of `eslint-config-next`.

**Spec:** `docs/superpowers/specs/2026-12-20-treyner-v2-design.md`, Phase 6. Done when a workout finished in airplane mode syncs afterwards and the app installs to a home screen.

## Global Constraints

- The Phase 5 plan's Global Constraints still hold: three languages through next-intl, `useFormat`, 360 px first, 44 px touch targets, no new dependencies, nothing bought, keyed or switched on without the user.
- Never saved: `/admin`, `/sign-in`, `/sign-up`, `/security`, passwords, `/auth`, and pages about a person (Home, Progress, History, My plan, Profile).
- Push and reminders are v2.1.

## Decisions

- **By hand, not Serwist:** no new package without the user.
- **Which pages:** an allow list, `/workouts`, `/plans`, `/exercises`, `/lessons`, one of each, and the player. Everything else shows the offline page, which lists the workouts saved on the phone.
- **Opening a workout also saves its player**, pictures included, so somebody can open it at home and train without a connection.
- **Accounts:** `src/proxy.ts` sends `x-treyner-account` (the user's id, or `guest`) with each page. A page from another account empties the saved pages first; so do signing in and signing out. An answer asked for before the account changed is thrown away.
- **New versions:** the address of the worker holds the build (`/sw.js?v=<build>`), so each release installs a new worker. It takes over at once and fetches the saved pages again; until that works, the old copy stays, with its own scripts. Files no saved page needs are deleted.
- **Slow network:** a saved page is shown after 5 seconds without an answer.
- **`experimental.useOffline` stays off:** it holds a failed navigation until the connection returns, so a saved page would never open.
- **Install card:** shown on Home only after a finished workout, and never again once closed. Profile always has the instructions.

## Left for later phases

- Push, badges, reminders: v2.1. Home, Progress and History without a connection: later.

## Review Focus

1. Two people share a phone: B, or a guest, never sees a page saved for A, also offline and also when A's page was still loading at sign-out (Task 1, Task 2).
2. A release while pages are saved: offline they still open, with scripts that match (Task 1).
3. A page that failed, was not found, or was redirected is never saved over a good one (Task 1).
4. Connected to Wi-Fi without internet: `navigator.onLine` is true but nothing answers (Task 1, Task 2).
5. The phone's storage is full or off: the app works as before, only not offline (Task 1).

## File map

| Path | Responsibility |
|---|---|
| `public/sw.js` | The service worker |
| `src/lib/offline/{register,saved}.ts`, `src/components/offline/` | Registering, telling the worker about visits, reading what is saved |
| `src/app/[locale]/offline/page.tsx` | The offline page |
| `src/app/[locale]/manifest.webmanifest/route.ts`, `public/icons/`, `scripts/make-icons.ts` | Installing |
| `src/lib/install/`, `src/components/install-*.tsx` | Install card and instructions |
| `tests/sw.test.ts`, `tests/e2e/{offline,install,accessibility}.spec.ts` | Tests |

---

### Task 1: The service worker

**Files:** Create `public/sw.js`. Test: `tests/sw.test.ts` (runs the file in `node:vm` with stand-in caches and network).

**Interfaces:** Produces
- Caches `treyner-pages` (key: path without query; header `x-title`), `treyner-files`, `treyner-shell` (offline pages), `treyner-meta` (`/account`, `/build`).
- Messages in: `{ type: 'visited', path }`, `{ type: 'forget' }`.
- Reads the response header `x-treyner-account`.

- [ ] **Step 1:** Failing tests: `/workouts/a` is saved with its scripts and its player, and answers when the network fails; `/ru/workouts` and `/en/exercises/b` too; `/admin`, `/en/admin/users`, `/sign-in`, `/progress`, `/` are never saved; offline they answer with the offline page of their language; a query offline is redirected to the saved path; a 404, a redirect, a `noindex` page and a failed answer do not replace a saved page; a page from another account empties the saved ones; an answer asked for before `forget` is not saved; if one script cannot be fetched the page is not saved; a new build fetches saved pages again, keeps the old copy when that fails, and deletes files nobody uses; no answer in 5 s shows the saved copy; POST, RSC and other sites' requests are left alone; a full cache still lets the page through.
- [ ] **Step 2:** `npx vitest run tests/sw.test.ts` FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 2: Offline in the app

**Files:** Create `src/lib/offline/{register,saved}.ts`, `src/components/offline/{keep-offline,saved-workouts,try-again}.tsx`, `src/app/[locale]/offline/page.tsx`. Modify `src/proxy.ts`, `src/lib/supabase/refresh-session.ts`, `src/app/[locale]/layout.tsx`, `next.config.ts`, `src/components/auth/{sign-out-button,auth-form,code-form}.tsx`, `playwright.config.ts`, page titles. Test: `tests/e2e/offline.spec.ts`.

**Interfaces:** Produces `forgetPages(): Promise<void>`, `savedWorkouts(locale): Promise<{ path: string; title: string }[]>`, `NEXT_PUBLIC_BUILD`.

- [ ] **Step 1:** Failing browser tests: a signed-in person opens a workout, loses the connection, plays it from a cold load to the finish, and the workout reaches the account when the connection returns; the library and an exercise open offline; Progress shows the offline page with the saved workout; after signing out, A's pages are gone; `/admin` never enters any cache.
- [ ] **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 3: Installing

**Files:** Create the manifest route, icons, `src/lib/install/{rules,use-install}.ts`, `src/components/{install-card,install-help}.tsx`. Modify `layout.tsx`, `home-view.tsx`, `profile/page.tsx`, messages. Test: `tests/install.test.ts`, `tests/e2e/install.spec.ts`.

**Interfaces:** Produces `installWay({ standalone, prompt, userAgent, touchPoints }): 'installed' | 'button' | 'iphone' | 'menu'`.

- [ ] **Step 1:** Failing tests: `installWay` for Chrome with and without the event, iPhone, iPad that says it is a Mac, a real Mac, and an installed app; each language has its own manifest with one shared `id`; every icon exists in its stated size; Chrome finds no installability error; the card is not there before the first finished workout, and does not return once closed.
- [ ] **Step 2:** FAIL. **Step 3:** Build. **Step 4:** Pass. **Step 5:** Commit.

### Task 4: Accessibility

**Files:** Test: `tests/e2e/accessibility.spec.ts`. Modify what it finds.

- [ ] **Step 1:** axe (WCAG 2.1 A and AA) over the main pages, the player, sign-in and the offline page, 360 px, light and dark, plus no sideways scrolling, a title of its own on each page and 44 px targets. **Step 2:** Fix what it finds. **Step 3:** Pass. **Step 4:** Commit.

### Task 5: Speed

- [ ] **Step 1:** Measure the main pages at 360 px with a slow phone (4x CPU) and slow 4G: first and largest paint, layout shift, bytes of script. **Step 2:** Fix what is worth it, measure again, write both in the ledger. **Step 3:** Commit.

### Task 6: Small deferred items

- [ ] Beeps return after a phone call. No empty gap above My plan. Answers are saved also when no workout fits them. Each with a test where one can fail. Commit.

### Task 7: Finish

- [ ] README and design doc. Lint, types, all tests on a fresh production build. Self-review of the whole branch. Publish, check live, ledger.
