# Gym Workout Tracker — Frontend

React 19 + TypeScript + Vite 7 + Tailwind CSS 4. The app includes sign-up and
login through Supabase Auth, a profile provider, a workout calendar and personal
records. Signed-in users' workouts are read from and written to Supabase
(`src/lib/workoutsApi.ts`); without Supabase configured the app runs as a local
demo backed by localStorage.

## Run locally

Requires Node.js 22 or newer. The installed `@supabase/supabase-js` package
declares `node >=22.0.0`, and Frontend CI uses Node.js 22.

```bash
cd frontend
npm install
npm run dev
```

Open the localhost URL shown by Vite (usually http://localhost:5173).

## Quality checks

```bash
npm run lint
npm run test
npm run test:coverage
npm run build
```

`npm run test:coverage` runs the Vitest suite once with V8 coverage. Frontend CI
also runs that command and writes the statement, branch, function and line
percentages to the check run summary. Coverage reports are uploaded as the
`frontend-coverage` artifact.

## Supabase handoff

Copy `.env.example` to `.env.local` and supply the project URL and
**publishable** key. Without those values, the app runs in local demo mode.
With them, the sign-up/login and profile flows use Supabase Auth and the
`profiles` table, and workouts are loaded, saved, edited and deleted in Supabase
(see `src/lib/workoutsApi.ts` and `src/useWorkoutStore.ts`). Signed-in users never
see the sample workouts; a new account starts with empty charts and zero totals.
The client is in `src/lib/supabase.ts`. Do **not**
expose service-role/secret keys in the browser or commit credentials.

## Pages

- Dashboard — statistics and recent workouts
- Workouts — add a local workout with exercises, sets, reps and weight
- History — browse a workout calendar and search, review or delete local entries
- Progress — volume trend and personal records from local workout data
- Profile — signed-in account details, or the local demo profile when signed out

Demo data is seeded the first time the app opens. The Reset demo action restores
those records. While workout persistence remains browser-local, data is not
shared with other users.

## Team workflow

Use feature branches, open pull requests to `main`, request teammate reviews, and link each PR and Jira task in the sprint report. No automated production deployment is enabled by this frontend PR.
