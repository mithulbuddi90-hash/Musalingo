# Musalingo

> The free, open source way to learn languages. Cheaper than chai.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mithulbuddi90-hash/musalingo)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)

Musalingo is a Duolingo-style language learning Progressive Web App (PWA) built with **vanilla JavaScript**, **no build step**, and **no framework**. It runs on a single Node/Express process, stores learning progress in Firebase, and generates AI-powered practice questions through the Gemini API.

**Beta target: November 14, 2026** — codename *"Vibreta"*.

## Features

- AI-generated lessons in 14+ languages
- 10 question types (multiple choice, listen, speak, spell, match pairs, and more)
- Chess training with Stockfish and an AI Coach
- Offline mode — cached lessons work without Wi-Fi
- Free forever. No forced ads.

## Quick start

```bash
git clone https://github.com/mithulbuddi90-hash/musalingo.git
cd musalingo/musamain
cp .env.example .env
# Edit .env with your keys
npm install
node server.js
```

## Configuration

Copy `.env.example` to `.env` and add the credentials for the services you use.
Never commit `.env` or service-account credentials.

Set `ADMIN_KEY` to a long, unique secret to authorize requests to
`/api/admin/telemetry/summary` with the `x-admin-key` header. The telemetry
dashboard itself uses a Firebase user with the `admin: true` custom claim.

## Deployment

The root `render.yaml` configures the Render web service. Add its environment
variables in the Render dashboard before deploying.

### Weekly leagues

Weekly leagues use Firebase Cloud Functions, in addition to the existing Render
server. Enable billing for the Firebase project, install the Firebase CLI, and
log in before deploying from the repository root:

```bash
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes,functions
```

The functions run in `us-central1` on Node.js 22. New user profiles are assigned
to bronze and placed into a cohort automatically; the first leaderboard visit
also ensures membership for existing profiles. The scheduled league reset runs
at Monday 00:00 UTC, ranks each cohort, resets weekly XP, and creates the next
set of cohorts. The Firestore composite index may take several minutes to build
after deployment.

Deploy the updated Express server through the configured Render service as
well; it supplies the authenticated XP-award endpoint.

Signed-in lesson XP is awarded by `/api/award-lesson-xp` on the Render server.
Firestore rules block direct client changes to total XP, weekly XP, league tier,
and cohort ID. The award endpoint verifies Firebase ID tokens, de-duplicates
event IDs, limits individual awards to 100 XP, and caps awards at 500 XP per UTC
day. This prevents direct Firestore tampering; lesson completion itself is still
reported by the browser, not independently re-graded by the server.

Run the focused league ranking tests from the functions directory:

```bash
cd functions
npm test
```

For an end-to-end check, deploy to a Firebase staging project, sign in with a
test account, verify its `duolingo.leagueTier` and `duolingo.cohortId`, and
confirm its live board contains only that cohort. Verify a direct client write
to `leagueTier`, `cohortId`, or `weeklyXp` is rejected, while a lesson award
changes weekly XP through the server endpoint. Exercise the weekly reset in
staging by temporarily changing its schedule to a near-future UTC time and
deploying functions; verify tier changes, weekly XP reset, and new cohorts,
then restore the Monday schedule and redeploy. Do not run that test against
production user data.
