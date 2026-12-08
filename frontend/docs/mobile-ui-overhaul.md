# Mobile UI overhaul: status

Branch: `ui/mobile-app-overhaul`. This is a presentation and interaction upgrade only: colours, fonts, logo, API, routes and data models do not change.

## Commands (run from `frontend/`)
- `npm run lint`: ESLint. The repo already had about 129 problems (74 errors) before this work. Check the files you change against `HEAD` so no new ones are added.
- `npm run typecheck`: `tsc --noEmit`
- `npm test`: node test runner over `src/**/*.test.ts` (loader in `scripts/test/`)
- `npx next build`: production build. If Next prints a one-time "SecurityFatalError … retry" notice, rerun the build.

## Baseline (before any change, build of `879219d`)
| Metric | Home `/home` | Detail `/tangazo/<id>` |
|---|---|---|
| Lighthouse mobile score | 0.51 | 0.36 |
| LCP | 4.92 s | 7.66 s |
| TBT | 4018 ms | 13038 ms |
| CLS | 0 | 0 |

Static output: JS 2,439,249 B, CSS 160,107 B (all of `.next/static`).
Lighthouse ran locally with the default mobile throttling (4x CPU, slow 4G) against `next start` on `localhost:3000`. The production API only allows CORS from `localhost:3000`, not `127.0.0.1:3100`.
Baseline screenshots: `.ui-review/before/` (git-ignored). Only the Home-top set finished.

## Phases
1. **Done: sheets and native primitives.** BottomSheet has a focus trap, returns focus to the opener, closes on flick, Escape or Android back, and its scrim follows the drag. It also has an optional expand snap (used by LocationSheet). `SheetSelect` replaces every native `<select>` (identity verification, admin review). Hover styles now apply only under `@media (hover: hover)`. Added the test runner and the `typecheck`/`test` scripts.
2. **In progress: cards.** Done: the whole card is tappable (the text reuses the photo link, so the shared-element transition still works), prices use tabular numbers, and offscreen images get lazy/async hints. Still to do: review the photo-less card and the skeletons against the screenshots.
3. **Detail.** "Request viewing" is already a sheet with a date strip (`ListingFacts`). Still to do: check the sticky CTA portal and the gallery swipe.
4. **Home chrome and bottom nav.** Hide-on-scroll and `--nav-offset` already exist (`html[data-home-bar]`). Still to do: verify the budgets at 390x844.
5. **Other screens** (wizard, chat, profile, auth): grouped rows and keyboard-aware CTAs.
6. **Verification.** After-screenshots in `.ui-review/after/`, the regression checklist, and re-measured metrics.

## After Phase 1 and part of Phase 2
Static output: JS 2,489,061 B (+2.0%), CSS 161,297 B (+0.7%).
