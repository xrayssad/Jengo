# Ramani: house plans marketplace and designer profiles

Status: Phase A in progress. Everything is behind `PLANS_ENABLED` (backend) and
`NEXT_PUBLIC_PLANS_ENABLED` (frontend), default off.

## What exists (Step 0 findings)

| Area | Finding |
| --- | --- |
| Backend | FastAPI (`backend/app/main.py`), Supabase Postgres via `supabase-py`. No ORM. Schema changes are hand-run SQL files in `backend/scripts/*.sql`. |
| Auth | `security.current_user` validates the Supabase JWT; `profiles.role = 'admin'` marks admins (`security.is_admin`). |
| Users | `profiles` table (full_name, username, avatar_url, is_verified, verified_type). Blue tick = `is_verified`. |
| Categories | `backend/app/categories.py` + `pricing.clean_fit` (JSON `fit`). An old `ramani` listing category exists for printed/survey map services; it is untouched. Frontend config: `src/lib/categories.config.ts`. |
| Storage | Supabase Storage. Public bucket `listing-photos` (`uploads.py`), private bucket `verification-private` with signed URLs (`trust.py`). Cloudinary only for reels. |
| Verification | `trust.py`: `verification_requests`, `verification_audit`, admin queue `/admin/verification/*`, `reports` table. |
| Payments | `fit.py` `/payments` stub. No provider interface yet; Phase B adds one. |
| Search | Client-side scoring in `src/lib/productSearch.ts` with synonym groups. |
| Frontend | Next 16 App Router, client pages, `AuthGate`, `BottomSheet`, `SheetSelect`, `ScreenHeader`, `PhotoPicker`, i18n SW/EN (`useI18n`). |
| Tests | Backend: `unittest` scripts in `backend/scripts/test_*.py`. Frontend: `node --test` over `src/**/*.test.ts`. |

## Design

### Backend (`backend/app/plans/`)
- `config.py`: flags, enums, size limits.
- `rules.py`: pure validation (plan payload, readiness rules, packages, declarations), plot-fit checker, filtering, sorting, search synonyms.
- `files.py`: upload validation (allow-list, magic bytes, size caps, executable and archive checks, filename sanitising), virus-scan hook (no-op default), watermarking (Pillow; PDF pages via pypdfium2), optional perceptual hash.
- `store.py`: `Store` interface with `SupabaseStore` (production) and `MemoryStore` (tests and local demo); `Files` interface with Supabase buckets and an in-memory mock.
- `api.py`: router. Every route depends on `PLANS_ENABLED`; when the flag is off every route answers 404.
- Tables (SQL in `backend/scripts/plans.sql`): `designer_profiles`, `designer_registrations`, `plans`, `plan_packages`, `plan_media`, `plan_saves`, `plan_inquiries`, `plan_requests`, `plan_quotes`, `plan_reports`, `plan_audit`.
- Buckets: `plan-previews` (public: watermarked previews and renders), `plan-files` (private: registration documents and deliverables; signed URLs only).

### Frontend
- Flag: `PLANS_ENABLED` in `src/lib/productFlags.ts`, read from `NEXT_PUBLIC_PLANS_ENABLED`.
- Copy and legal text: `src/lib/plans/copy.ts` (SW and EN constants in one file).
- Logic: `src/lib/plans/fit.ts`, `filters.ts`, `wizard.ts` (pure, tested).
- Routes: `/plans`, `/plans/[id]`, `/plans/new`, `/plans/mine`, `/plans/request`, `/plans/requests`, `/designers`, `/designers/[id]`, `/designers/me`, `/plans/takedown`. Each route sends you home when the flag is off.
- Home: a "Ramani" tile (ruler icon) is added only when the flag is on.

## Phases
- Phase A (no payments): done, flag off. Screens reviewed at 360/390/430 px, light and dark.
- Phase B (`PLANS_PURCHASE_ENABLED`): orders, licence certificate, signed delivery, refunds. Not started.
- Phase C: reviews, boosts, BoQ-to-materials, duplicate-design checks.

## Progress log
- Step 0 done.
- Phase A backend: `backend/app/plans/` (config, rules, files, store, api), SQL `backend/scripts/plans.sql`, tests `backend/scripts/test_plans.py` (in-memory store and mock storage), SQL tests `backend/scripts/test_plans_sql.py` (throwaway local PostgreSQL), local demo `backend/scripts/seed_plans.py` (refuses unless `DEBUG=true`).
- Phase A frontend: routes `/plans`, `/plans/[id]`, `/plans/new`, `/plans/mine`, `/plans/request`, `/plans/requests`, `/plans/takedown`, `/designers`, `/designers/[id]`, `/designers/me`, `/admin/plans`; Home tile, drawer link, search suggestion and the plot-page block, all behind the flag. When the flag is off, `next.config.ts` redirects every Ramani route to `/home`.

## How to run locally (no production data)
```
cd backend && DEBUG=true venv/bin/python -m scripts.seed_plans --port 8000
cd frontend && NEXT_PUBLIC_PLANS_ENABLED=true NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run build && npx next start -p 3000
```
To sign in, set localStorage `jengo_token` and `jengo_user` to a demo user (`demo-buyer`, `demo-asha`, `demo-baraka`, `demo-admin`).

Tests:
```
cd backend && venv/bin/python -m unittest scripts.test_plans scripts.test_plans_sql
cd frontend && npm test
```

## Deploy order
Follow [ramani-deploy-runbook.md](ramani-deploy-runbook.md): backup and staging first, backend with flags off, `plans.sql` then `plans_hardening.sql`, read-only smoke tests, backend flag, then frontend flag and rebuild. It also covers buckets, environment variable names, the scanner, monitoring and rollback.

Legal texts and questions for a lawyer and AQRB: [ramani-legal-review.md](ramani-legal-review.md).

## Known limits and remaining work
- Phase B (purchases, `PLANS_PURCHASE_ENABLED`) and Phase C are not built.
- Without a scanner (`CLAMD_HOST` or `set_scanner`) in `required` mode, deliverables, PDF attachments and registration PDFs wait for an admin in the Files tab.
- Covers and gallery images are marked clean because the served bytes are rebuilt from pixels; the original is still scanned when a scanner exists.
- EXIF/GPS is removed from images only. PDF metadata (author, software) is kept.
- An inquiry counts once per buyer, plan, channel and day.
- Rate limits key on the IP the backend sees; behind a proxy, uvicorn needs `--proxy-headers`.
- Blocking applies to plan chats only; the app has no general block list yet.
- Legal texts in `src/lib/plans/copy.ts` need review by a lawyer, and the signer rules by AQRB/ERB.
