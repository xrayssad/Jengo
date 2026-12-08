# Mobile UI overhaul: status

Branch: `ui/mobile-app-overhaul`. This is a presentation and interaction upgrade only: colours, fonts, logo, API, routes and data models do not change.

## Commands (run from `frontend/`)
- `npm run lint`: ESLint. The repo already had about 129 problems (74 errors) before this work. Check the files you change against `HEAD` so no new ones are added.
- `npm run typecheck`: `tsc --noEmit`
- `npm test`: node test runner over `src/**/*.test.ts` (loader in `scripts/test/`)
- `npx next build`: production build. If Next prints a one-time "SecurityFatalError … retry" notice, rerun the build.

## Measuring (important)
`.env.local` points the API at `127.0.0.1:8000`. For screenshots and Lighthouse, build and start with
`NEXT_PUBLIC_API_URL=https://jengo-qkq1.onrender.com` (GET requests only; the first request after Render sleeps takes about 30 s).
Use port 3000, because the API allows CORS only from `localhost:3000`. Lighthouse on the dev machine is noisy (load average about 6),
so compare alternating before/after rounds, each the median of 3 runs.

## Metrics (Lighthouse mobile, simulated 4x CPU, slow 4G; same production API)
| | Home LCP | Home TBT | Detail LCP | Detail TBT | CLS |
|---|---|---|---|---|---|
| Baseline `879219d` (4 rounds) | 4.5–6.6 s | 1.8–5.0 s | 4.6–5.2 s | 0.75–1.9 s | 0 |
| Branch, final CSS (2 rounds) | 4.3–5.3 s | 2.5–5.7 s | 5.0–5.1 s | 1.1–1.8 s | ≤ 0.022 |

The ranges overlap, so no measurable regression. An earlier version used `container-type` on every card plus a `:has()` selector.
It measured slower in 3 out of 3 rounds (detail TBT about +500 ms), so it was replaced with plain selectors.
On Home, LCP is the hero listing photo, which now sits fully inside the first viewport. It waits for the API response, so the frontend alone cannot move it much (it already loads eagerly with priority).
The first baseline in the previous session ran with the API unreachable, so those numbers are not comparable.

Static output: JS 2,439,249 → 2,488,997 B (+2.0%), CSS 160,107 → 162,963 B (+1.8%).
Screenshots: `.ui-review/before/` (390 px, baseline) and `.ui-review/after/` (360/390/430 px, light and dark). Both are git-ignored.

## Phases
1. **Done: sheets and native primitives.** BottomSheet has a focus trap, returns focus to the opener, closes on flick, Escape or Android back, and its scrim follows the drag. It also has an expand snap (location). `SheetSelect` replaces every native `<select>`. Hover styles apply only under `@media (hover: hover)`. Added the test runner and the `typecheck`/`test` scripts.
2. **Done: cards.** The whole card is tappable (the text reuses the photo link, so the shared-element transition still works). Prices use tabular numbers and wrap instead of clipping. The heart is readable in dark mode. Offscreen images get lazy/async hints.
3. **Done: detail review fixes.** The price breakdown shows once. The sheet is solid when blur is off. The floating buttons are readable in dark mode. Compare is sized like the other actions. Price and date stay on one line at 360 px. "Request viewing" was already a sheet with a date strip.
4. **Done: Home chrome.** Location and search share one sticky row (61 px stack). A full listing card is visible at 390×844 on load. The featured heading inset is fixed. The drawer has even Log in/Register pills, and the Appearance switch wraps instead of clipping.
5. **Next: other screens** (wizard steps when logged in, chat, profile/settings): grouped rows, keyboard-aware CTAs. Screens that need login were only captured logged out (the welcome screen).
6. **Next: full regression checklist.** Walk every preserved behavior in the mission (intro and splash, PWA prompt, per-user isolation, reload reset, back-navigation stability, views counter, verification flows, geolocation in the wizard, and so on), then fast-forward `main` once everything passes.
