---
name: beveiligingscheck
description: Full security audit of NEXUS OS against a fixed 27-point checklist (auth, secrets, input, SQL/RLS, admin, CORS, headers, uploads, dependencies, secret scan, logging), ending in a Dutch report with findings and fixes. Use when Ethan types /beveiligingscheck, before a big release, or every few months.
disable-model-invocation: true
argument-hint: [optioneel: alleen een deel, bv. "api" of "sql"]
---

# Beveiligingscheck

Arguments: `$ARGUMENTS` (empty: the whole checklist; otherwise only the matching sections).
Read `nexus-security` first; it holds the rules this check verifies. This is an **audit**: read,
run read-only commands and report. Do not fix anything in the same run, and never run SQL on the
production database (read-only Supabase advisors are fine).

Idea from a reel (2026-12-04): a pre-launch checklist that most AI-built apps fail on a few
points, usually API keys and admin routes. This is the NEXUS version.

## How to run

1. Start from a fresh `origin/main`, `npm ci` if `node_modules` is stale.
2. Walk the checklist below. For each point write **OK**, **LET OP** (works, but could be
   better), **GAT** (a real hole) or **N.v.t.**, with the file and line or the command output
   that proves it. No verdict without evidence; if something can only be checked in a dashboard
   (Supabase, Vercel, Anthropic), say so and give Ethan the exact place to look.
3. Write the report in Dutch to `docs/beveiliging/<YYYY-MM-DD>.md` (template at the end). Compare
   with the previous report in that folder and say what changed.
4. Give each GAT and LET OP a proposed fix, smallest first. Every fix becomes its own PR
   (CLAUDE.md: one PR per item); ask Ethan on a decision card which to do.

## Checklist

### A. Accounts and access

1. **Authentication**: every `api/*.ts` that reads or spends something checks the Supabase token
   (`emailForToken` / `aiAccess`) or a strong per-item token (regex with >= 20 chars). List each
   endpoint with how it is protected. `grep -nE "emailForToken|aiAccess|TOKEN|token" api/*.ts`.
2. **Brute force and passwords**: Supabase Auth handles login rate limits. Check the advisors for
   `auth_leaked_password_protection` and minimum password length (dashboard › Authentication ›
   Providers › Email).
3. **Password reset**: "Wachtwoord vergeten?" in `apps/web/src/apps/Account.tsx` works through
   Supabase (link by email, `updateUser({ password })` only with a session).
4. **Admin**: every `admin_*` function starts with `if not public.is_nexus_admin()`;
   `nexus_admins` is not writable by `anon`/`authenticated`; the Beheer UI only hides, the
   database decides.
5. **Sessions on devices**: devices can be revoked (`devices.revoked_at`); pairing codes for
   Connect, Bridge and the watch expire.

### B. Secrets

6. **Keys hidden**: no server secret in the bundle. Build, then
   `grep -rlE "sk-ant-|service_role|sb_secret_|PRIVATE KEY" apps/web/dist` must find nothing.
   Only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and public client IDs may start with `VITE_`.
7. **Environment variables**: compare `.env.example` with what `api/` reads (`env('...')`,
   `process.env.`). Every server secret is documented there without a value.
8. **Secret scan of the history** (CI job `security` runs gitleaks with `.gitleaks.toml` on main and
   every PR; in a shallow clone run `git fetch --unshallow` first):
   `git log --all -p | grep -nE "sk-ant-[A-Za-z0-9_-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sb_secret_|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}"`
   plus decoding every committed JWT (`eyJ...`) and checking its `role` is `anon`.
   The Android `nexus-dev.keystore` is committed on purpose (sideload builds install over each
   other); flag it only if a store release ever uses it.
9. **Revoke old keys**: ask Ethan whether any key was ever pasted in a chat, screenshot or
   commit; if so, it must be rotated (Anthropic console, Vercel env, Supabase). Not checkable here.

### C. Input and data

10. **Server-side validation**: every `api/` body has a size cap (`MAX_*`, 413) and type checks
    before use. List endpoints without one.
11. **Parameterized queries**: no SQL built from strings. Client uses supabase-js / `rpc`; in
    migrations, `execute format(...)` only with `%I`/`%L`, never `%s` on user input.
    `grep -rn "execute format" supabase/migrations`.
12. **XSS**: no `dangerouslySetInnerHTML`, `.innerHTML =`, `eval(` or `new Function(` in
    `apps/web/src` or `packages/core/src` (tests excluded). Markdown rendering escapes HTML.
13. **SSRF**: server fetches of user-given URLs only reach allowed or public hosts
    (`publicUrl` in `api/calendar.ts`); redirects are re-checked.
14. **File uploads**: storage buckets are private with `file_size_limit`; paths start with the
    user id (RLS on `storage.objects`); `api/` caps base64 sizes (darts photo, study PDF).
15. **Prices and scores on the server**: NEXUS has no payments. Check that shared scores
    (darts online, card duels, ranglijst) are computed or bounded in SQL, not trusted from the
    client.

### D. Database

16. **RLS everywhere**: `supabase/tests/rls.sql` passes in CI; Supabase advisors (security) via
    the MCP `get_advisors` on the project, read-only. Report each lint with a verdict: tables
    with RLS but no policy are fine when only `security definer` functions touch them.
17. **Security definer functions**: `set search_path`, a caller check inside, and
    `revoke execute ... from anon` unless the function is token-based on purpose
    (`agenda_feed`, `push_action`, `message_reply*`). Trigger functions should not be callable
    through `/rest/v1/rpc` at all (revoke from `public, anon, authenticated`).

### E. Transport and browser

18. **HTTPS**: Vercel serves HTTPS only; check `Strict-Transport-Security` on the live site
    (in the browser's network tab or `curl -sI` from a machine that may reach it).
19. **CORS**: `cors()` in `api/_shared.ts` only allows the listed origins; no `*`.
20. **Security headers**: `vercel.json` + `securityHeaders.test.ts`. Check for a real
    `Content-Security-Policy` (`default-src`, `script-src`, `connect-src`), not only
    `frame-ancestors`. Tauri has its own CSP in `apps/desktop/src-tauri/tauri.conf.json`.
21. **CSRF**: `api/` authenticates with a bearer token in a header, not cookies, so CSRF does not
    apply; any new cookie-based endpoint needs a CSRF token or `SameSite=strict`.
22. **Rate limiting**: which `api/` endpoints can be called without login, and what does a flood
    cost (AI credits, upstream quota)? Note what Vercel Firewall rules exist (dashboard).

### F. Code and dependencies

23. **Vulnerable dependencies**: `npm audit` (split runtime vs. build-only with `npm ls <pkg>`),
    `cargo audit` in `apps/desktop/src-tauri` if installed, Gradle in CI only. The CI job
    `security` already blocks high/critical issues in shipped npm packages and any RustSec
    vulnerability; Dependabot (`.github/dependabot.yml`) opens monthly grouped updates.
24. **Unused packages**: dependencies in each `package.json` that nothing imports
    (`grep -rn "from '<pkg>'"`). Report, don't remove (CLAUDE.md: ask first).
25. **No debug in production**: no source maps in `apps/web/dist`, no `console.log` of tokens,
    keys or message text; error replies don't leak stack traces.

### G. Watch and report

26. **Logging and monitoring**: failed logins and `api/` errors are visible somewhere (Vercel
    runtime logs, Supabase auth logs); push/AI failures show a Dutch error to the user.
27. **Test the protections**: CI `database` job (RLS tests twice), `npm test` (header tests),
    and spot-check two holes by hand (an anon RPC call, an `api/` call without token) where
    possible. Then write the report.

## Report template

```markdown
# Beveiligingscheck NEXUS — <datum>

Gemaakt met /beveiligingscheck op main @ <commit>. Vorige check: <link of "geen">.

## Samenvatting
<2-4 zinnen: hoeveel OK, LET OP, GAT; het belangrijkste gat.>

## Wat Ethan zelf moet nakijken
<dashboard-stappen, elk met de plek: Supabase › ..., Vercel › ...>

## Resultaat per punt
| # | Punt | Oordeel | Bewijs |
|---|---|---|---|

## Voorgestelde fixes (elk een eigen PR)
1. ...
```
