# Lift Log

Personal workout logger PWA. Offline-first, all data stored on the device (IndexedDB). See [SPEC.md](SPEC.md).

## Develop

```bash
npm install          # .npmrc sets legacy-peer-deps (works around an npm 10 resolver bug)
npm run dev          # http://localhost:5173 (also exposed on your LAN for phone testing)
npm test             # Vitest: data/logic layer
npm run typecheck
npm run build        # type-check + production build into dist/
npm run preview      # serve the production build (service worker active)
```

**Testing on an iPhone during dev:** open `http://<your-mac-ip>:5173` in Safari on the same Wi-Fi.
Note that over plain http the service worker, wake lock and `navigator.share` are unavailable
(they need https), so offline/install behaviour can only be tested once deployed.

**Dev tools:** in dev builds, Settings has a “Seed 500 sessions” button for performance testing.
The dev console logs `[boot] data loaded in Xms`.

## Deploy (GitHub Pages)

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml): install → test → build → publish.

- One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
- The workflow sets `BASE_PATH` from the Pages config (`/<repo-name>/`, or `/` with a custom domain).
- Try the subpath build locally: `BASE_PATH=/workouts/ npm run build && npx vite preview --base /workouts/`
  (opens at `http://localhost:4173/workouts/` with the service worker active).
- Routing uses `HashRouter`, so refreshes never 404 on Pages.
- New deploys show an "Update available" toast in the installed app; tapping it reloads.
- Icons are generated with `npm run icons` (no dependencies) into `public/icons/`.

## Structure

```
src/
  data/        types, Dexie db, built-in exercises, repo (DB ops), lastPerformance,
               blocks (superset logic), sessionFactory, backup, migrations, seed
  state/       Zustand stores (settings, library, active session, history)
  features/    workouts/ (home, editor), active/, history/, exercises/, settings/
  components/  shared UI (NumberInput/WeightInput, ExercisePicker, sheets, chart…)
  lib/         timer, audio, wakeLock, format, id
```

## Schema changes

Bump `SCHEMA_VERSION` in `src/data/db.ts`, add a `db.version(n).upgrade(...)`, and add the matching
backup transform to `MIGRATIONS` in `src/data/migrations.ts` so old backup files still import.

## Pushing to main

The exact commands used to push changes to `main`:

```bash
cd /Users/timgreenwell/Sites/workouts
git remote -v                 # confirm origin -> https://github.com/timetoe/lift-log.git
git status --short            # review modified files
git branch -vv                # confirm on main, tracking origin/main
git diff --stat               # review the size of the change
git add -A
git commit -m "Update active workout, rest timer, audio and session detail"
git push origin main
```
