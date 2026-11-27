# Easy, secure sign-in Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One-tap Google sign-in and sign-up, fingerprint/face (passkey) sign-in, email kept, and a Google-style photo account menu, without weakening security.

**Architecture:** Better Auth's Google provider and the official `@better-auth/passkey` plugin, started from server actions and a small browser auth client; database hooks mark Google and passkey sessions as verified, carry the pre-chosen role into new accounts, refuse administrators and refuse linking to unconfirmed accounts. Migration 029 adds the passkey table and a photo preference.

**Tech Stack:** Next.js 16, Better Auth 1.7 (+ `@better-auth/passkey`), PostgreSQL (PGlite tests), Vitest, Playwright (virtual WebAuthn authenticator).

**Spec:** `docs/design/2026-11-24-easy-secure-sign-in.md`

## Global Constraints
- Branch `feat/easy-sign-in` on `feat/premium-redesign`. Admin screens stay English; everything else English + Urdu.
- Google scopes `openid email profile`; Google button hidden unless `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.
- Google and passkey sign-ins never need the email code; email/password unchanged; administrators: Google and passkeys refused.
- Link Google to an existing account only when `identity_users."emailVerified"` is true; otherwise "Sign in with your password first".
- Role for a new Google account comes only from a signed, http-only cookie set on the create-account page (10 minutes); no cookie → no account.
- `form-action 'self'` stays: the browser navigates to Google's URL; never submit a form to Google.
- Adding a passkey needs a session created within the last 10 minutes; an email notice follows; passkey offer hidden for 30 days after "Not now".

## Review Focus
1. A Google email that matches an unconfirmed account → nothing linked, clear message (Task 1 test).
2. An administrator's email via Google or a passkey → refused, no session (Task 1 test).
3. A tampered, expired or missing role cookie on Google sign-up → no account created (Task 1 test).
4. The account menu with a long name or email, in Urdu, on a 375 px phone → no overflow, Escape returns focus (Task 3 browser test).
5. Disconnecting Google when it is the only way in → refused with a message (Task 4 test).

---

### Task 1: Server — Google, passkeys and sign-in rules
**Files:** Create `database/migrations/029_sign_in_methods.sql`, `src/modules/accounts/sign-in-rules.ts`, `src/lib/auth-client.ts`; modify `src/lib/database/auth-options.ts`, `src/app/api/auth/[...all]/route.ts`, `src/lib/database/auth-server.ts`; tests `tests/unit/sign-in-rules.test.ts`, `tests/db/sign-in-methods.test.ts`.
**Interfaces (produces):**
- `signupRoleCookie(role: "patient" | "provider", profession: "nurse" | "physiotherapist" | null, secret: string, now?: number): string` and `readSignupRole(value: string | undefined, secret: string, now?: number): { accountType: "patient" | "provider"; profession: string | null } | null` (HMAC-SHA256, 10-minute expiry). Cookie name `cah_signup_role`.
- `isVerifiedSignInPath(path: string): boolean` — true for `/callback/google` and `/passkey/verify-authentication`.
- `linkDecision(user: { emailVerified: boolean; role: string }): "link" | "confirm-first" | "refuse-admin"`.
- Migration 029: `public.identity_passkeys` (Better Auth passkey fields, `userId` → `identity_users` on delete cascade) granted to `careathome_auth` only; `identity_users."photoHidden" boolean not null default false`.
- Auth route allow-list adds `callback/google`, `passkey/generate-authenticate-options`, `passkey/verify-authentication`, `passkey/generate-register-options`, `passkey/verify-registration`.
- `authClient` (browser) with `passkeyClient()`.
- [ ] Unit tests: cookie round-trip; tampered → null; 11 minutes old → null; role "admin" → null; `isVerifiedSignInPath("/sign-in/email")` false; `linkDecision` for unconfirmed → "confirm-first", admin → "refuse-admin", confirmed patient → "link".
- [ ] DB test: 029 applies; `careathome_auth` can insert/select `identity_passkeys`; `authenticated` and `careathome_app` cannot select it; `photoHidden` defaults false.
- [ ] Implement; hooks: `user.create.before` (Google path: role from cookie or refuse), `account.create.before` (Google link rules, admin refusal), `session.create.before` (verified paths → `emailOtpVerified: true`; admin on verified path → refuse; Google path → refresh `image` unless `photoHidden`), notice email after Google is linked to an existing account.
- [ ] `npx.cmd vitest run tests/unit/sign-in-rules.test.ts tests/db/sign-in-methods.test.ts` PASS → commit `feat(auth): Google and passkey sign-in rules`.

### Task 2: Sign-in and create-account screens
**Files:** modify `src/app/auth/page.tsx` (and its form components), `src/modules/accounts/actions.ts`; create `src/components/social-sign-in.tsx`.
**Interfaces:** server actions `startGoogle(mode: "sign-in" | "sign-up", form: FormData): Promise<{ url?: string; error?: string }>` (sign-up validates role/profession, sets the cookie, calls `auth.api.signInSocial` with `requestSignUp`, `disableImplicitSignUp` on sign-in); client `GoogleButton`, `PasskeySignIn` (shown when `PublicKeyCredential` exists).
- [ ] Sign-in: Google button, fingerprint button, divider, email form unchanged. Create account: role step (Patient or family member · Care professional → Nurse/Physiotherapist), then Google or the email form.
- [ ] Errors in plain words (no account yet → link to create one; confirm first; administrators use password).
- [ ] Commit `feat(auth): Google and fingerprint on sign-in and create-account`.

### Task 3: Photo account menu
**Files:** create `src/components/account-menu.tsx`; modify `src/components/workspace-shell.tsx`, `src/app/dashboard/layout.tsx`, `src/styles/premium.css`.
**Interfaces:** `AccountMenu({ name, email, role, image })`; layout passes `account.user.email` and `image` (null when `photoHidden`).
- [ ] 40 px round photo button (initials fallback, `referrerPolicy="no-referrer"`), card with 64 px photo, name, email · role, **Manage your account**, My profile (not admin), Language (not admin), Display, Help and support, Sign out; menu-button keyboard pattern, outside click and Escape close, focus return; phone: sheet from top; phone top bar = title · bell · photo.
- [ ] Browser test `tests/e2e/account-menu.spec.ts`: opens with Enter, Manage your account → `/dashboard/settings`, Escape returns focus, Urdu at 375 px no overflow.
- [ ] Commit `feat(design): photo account menu`.

### Task 4: Sign-in and security settings, passkey offer
**Files:** create `src/components/sign-in-security.tsx`, `src/components/passkey-offer.tsx`, `src/modules/accounts/sign-in-actions.ts`; modify `src/modules/care/screens/settings.tsx`, `src/modules/home/*.tsx`, privacy page.
**Interfaces:** server actions `connectGoogle()`, `disconnectGoogle()` (refused unless a password account exists), `removePasskey(id)`, `setPhotoHidden(hidden: boolean)`, `passkeyAdded()` (sends the notice when a passkey was created in the last 2 minutes); `PasskeyOffer({ sessionFresh })` on patient and professional homes.
- [ ] Settings panel: Google connected/connect/disconnect, passkeys list with add/remove, password (change or "set a password by email"), photo switch; offer card with Turn on / Not now (30 days).
- [ ] Unit test: disconnect refused when Google is the only account; browser test with a virtual authenticator: password sign-in → add passkey → sign out → fingerprint sign-in lands on the dashboard without an email code.
- [ ] Privacy notice line about Google name, email and photo; Urdu for every new line.
- [ ] Commit `feat(auth): sign-in and security settings, passkey offer`.

### Task 5: Checks and docs
- [ ] typecheck, lint, `npm.cmd test`, build; browser suites on local review mode; Urdu review sheet export.
- [ ] Docs: PROGRESS, TEST_RESULTS, DESIGN_SYSTEM (account menu), LOCAL_RUNBOOK (Google key setup), design as-built; commit.
