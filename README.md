[![Frontend CI](https://github.com/MahdiMahin/gym-workout-tracker/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/MahdiMahin/gym-workout-tracker/actions/workflows/frontend-ci.yml)
[![Supabase CI](https://github.com/MahdiMahin/gym-workout-tracker/actions/workflows/supabase-ci.yml/badge.svg)](https://github.com/MahdiMahin/gym-workout-tracker/actions/workflows/supabase-ci.yml)

# Gym Workout Tracker

A gym workout tracker with a working React frontend, Supabase authentication,
and a PostgreSQL/Supabase backend.

## Status

🚧 In development. The UI, sign-up/login, workout calendar, personal records,
workout forms, and test suites are implemented. Signed-in users' workouts and
profiles are stored in Supabase. Without Supabase configured, the app runs as a
local demo that keeps sample workouts in browser localStorage.

## Implemented features

- Create account, log in and log out through Supabase Auth
- Create, edit and delete workout entries
- Record exercises, sets, reps and weights, saved to your account
- Edit your profile (display name, bio, experience level)
- Review workout history in a calendar
- Calculate personal records and workout statistics
- Edit theme and reset demo workouts

## Planned features

- Save workouts and profiles to the hosted database from the frontend
- Saved workout templates and exercise-library search

## Prerequisites

- **Node.js:** 22
- **Package manager:** npm
- **Docker and Supabase CLI:** required to run the local database and database tests

## Getting started

### Setup

From the repository root, install the frontend dependencies:

```bash
cd frontend
npm ci
```

### Run locally

From `frontend/`, start the development server:

```bash
npm run dev
```

To start the local Supabase services, run `supabase start` from the repository root.

## Tests

Run frontend tests from `frontend/`:

```bash
npm run test
```

Run frontend tests with coverage:

```bash
npm run test:coverage
```

The Frontend CI workflow runs this coverage command and adds the statement,
branch, function and line percentages to the run summary.

Run database tests from the repository root:

```bash
supabase test db
```

## Project structure

- `frontend/` — React, TypeScript and Vite app. See [frontend/README.md](frontend/README.md).
- `supabase/` — backend: database migrations, Row Level Security, pgTAP tests and
  local Supabase config. See [supabase/README.md](supabase/README.md).
- `monitoring/` — API heartbeat script, metrics summary script and runbook.
- `.github/workflows/frontend-ci.yml` — lint, tests/coverage and production build
  for pull requests and pushes to `main`.
- `.github/workflows/supabase-ci.yml` — migration apply, schema lint and pgTAP
  tests for pull requests and pushes to `main`.
- `.github/workflows/heartbeat.yml` — scheduled Supabase API probes and metrics
  recording to the `metrics` branch.

## Configuration

Copy the example environment file:

```bash
cp frontend/.env.example frontend/.env.local
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as needed. Never
commit secrets, service-role keys, or database passwords.

## Contributing

Contributions are welcome. Please open an issue to discuss a significant change
before submitting a pull request. Add project-specific development, formatting,
and pull request guidelines here as they are established.

## License

TODO: Choose a license and link to the license file when one is added.
