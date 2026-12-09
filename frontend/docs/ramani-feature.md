# Ramani: house plans marketplace and designer profiles

Status: Phase A and the off-app Phase B are built. Ramani is live. `PLANS_ENABLED`
(backend) and `NEXT_PUBLIC_PLANS_ENABLED` (frontend) default to true and act as kill switches: set either to `false` to switch Ramani off. In-app payments stay off
(`PLANS_PAYMENTS_ENABLED`, default false): orders are paid outside Jengo and the seller
confirms receipt.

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
- `orders.py`: orders paid outside Jengo (state machine below), licence PDF, signed delivery, public licence check, admin orders.
- `reviews.py`: verified reviews, custom-request lifecycle (decline quote, engaged, complete, expiry), saved designers and saved plans.
- `licence.py`: licence certificate PDF (Pillow) and stamped deliverables (cover page plus a "Licensed to ... / order ..." mark, pypdfium2).
- `payments.py`: `PaymentProvider` interface with `NullProvider` only. It answers "not available"; no route can mark an order paid on the buyer's word.
- Tables added by `backend/scripts/plans_orders.sql` (additive): `plan_orders`, `plan_order_events`, `plan_reviews`, `designer_saves`; columns `plan_requests.completed_at` and `engaged_at`.
- Tables (SQL in `backend/scripts/plans.sql`): `designer_profiles`, `designer_registrations`, `plans`, `plan_packages`, `plan_media`, `plan_saves`, `plan_inquiries`, `plan_requests`, `plan_quotes`, `plan_reports`, `plan_audit`.
- Buckets: `plan-previews` (public: watermarked previews and renders), `plan-files` (private: registration documents and deliverables; signed URLs only).

### Frontend
- Flag: `PLANS_ENABLED` in `src/lib/productFlags.ts`, read from `NEXT_PUBLIC_PLANS_ENABLED`.
- Copy and legal text: `src/lib/plans/copy.ts` (SW and EN constants in one file).
- Logic: `src/lib/plans/fit.ts`, `filters.ts`, `wizard.ts` (pure, tested).
- Routes: `/plans`, `/plans/[id]`, `/plans/new`, `/plans/mine`, `/plans/request`, `/plans/requests`, `/plans/orders` (Ununuzi wangu / Oda za wateja), `/plans/orders/[id]`, `/plans/licence`, `/plans/saved`, `/plans/compare`, `/designers`, `/designers/[id]`, `/designers/me`, `/plans/takedown`. Each route sends you home when the flag is off.
- "+" post flow: step 1 of `/weka-tangazo` has a "Ramani" card (ruler icon, hint "Uza ramani za nyumba"). It opens the plan wizard (`/plans/new`) directly. A guest logs in and comes back to the wizard (`jengo_return`, cleared after use).
- Anyone signed in can post a plan. A plan belongs to the user account (`plans.seller_id`); the seller name, phone and WhatsApp shown on it live in `plans.attributes.seller`, default from the account and can be edited. Phone numbers are only given out by the inquiry route. No migration was needed.
- Wizard step 1, "Wewe ni nani?", is optional and can be skipped: seller type (Mbunifu aliyesajiliwa, Kampuni ya ubunifu, Mchoraji ramani, Mhandisi, Mkadiriaji majenzi, Mmiliki wa ramani), seller name and phones, and an optional registration (AQRB/ERB, number, expiry; the certificate file is optional and can be added from the designer profile).
- Designer profiles are no longer offered anywhere in the app (10 Dec 2026): the prompts on Profile, the success screen after publishing, the owner's plan page, "Ramani zangu", `/designers` and `/plans/requests` are gone. Existing profiles, their data and pages stay: `/designers/[id]` and `/designers/me` work by direct URL, the seller card links to a profile only when one exists, and "Ramani zangu" shows "Wasifu wangu" only to someone who has one. The `/designers` shortcut on `/plans` shows only when the directory has someone in it. A plan posted without a profile shows the seller identity and no profile link.

## Custom requests (10 Dec 2026)
- Who sells into requests: anyone signed in with at least one **published** plan (`_require_seller`, server side). Without one, `/plan-requests/inbox` and quoting answer 403 `need_published_plan`, and `/plans/requests` shows "Weka ramani yako ili uone maombi na utume bei" with a button to `/plans/new`. A paused or draft plan does not count. No designer profile is needed anywhere.
- What a seller sees: every open request that is not their own and not addressed to another seller (`R.seller_can_quote`). A request with `designer_id` (an invited seller) goes to that seller only; a buyer may invite someone with a published plan or an existing profile.
- Quotes show the seller's account identity (`_seller_card`); the name links to `/designers/[id]` only when `has_profile`. After acceptance the phone comes from the plan seller details or the account (`_account_seller`).
- Attachments (`R.can_open_attachments`): the requester, admins, the invited seller and the seller whose quote was accepted. Other sellers get the brief with `attachments: []` and `attachments_hidden: n`, and the link endpoint answers 404 (same as "not found"). Links stay private, five minutes and audited. There is no in-app chat on a quote, so "a conversation about the quote" is covered by acceptance (the buyer then contacts the seller off-app).
- Notifications on a new request (`_matching_sellers`): from published plan data only. The style words in `style_notes` (`R.STYLE_WORDS`, SW and EN) are matched against each seller's published plan styles; an invited request notifies only the invited seller; no style named means no notification. Plans carry no region, so region cannot be matched from plan data. At most `REQUEST_NOTIFY_MAX` (200) sellers; request and quote rate limits are unchanged.
- Entry points elsewhere: `RamaniLinkCard` on My posts (to `/plans/mine`), Favorites (to `/plans/saved`) and Search (a "Ramani" chip, plus a card when the query looks like a plan search). All hidden when the flag is off.
- Readiness rules live in one config, `PLAN_READINESS_RULES` (`backend/app/plans/config.py`, mirrored in `frontend/src/lib/plans/wizard.ts`), checked on create, edit and publish:

  | Readiness | Needs | Shown as |
  | --- | --- | --- |
  | `concept` | nothing | "Ramani ya wazo, haijasainiwa kwa kibali" |
  | `developed_design` | a declared registration (entered by the seller, waiting or verified) | "Usajili haujahakikiwa" until an admin verifies it; never the verified mark before that |
  | `permit_set_signed`, `construction_set` | a registration verified by an admin, plus the signing architect (AQRB) and engineer (ERB) on the plan | verified mark |

  Locked levels in the wizard say why and how to unlock them. This is the conservative default pending legal review.
- Open Graph tags (title, description, cover) on `/plans/[id]` and `/designers/[id]` (`src/lib/plans/meta.ts`).
- Home: a "Ramani" tile (ruler icon) is added only when the flag is on.

## Phases
- Phase A (no payments): done. Screens reviewed at 360/390/430 px, light and dark.
- Phase B, payment outside Jengo: done (orders, licences, delivery, reviews, custom requests, extras).
- In-app payments (`PLANS_PAYMENTS_ENABLED`): not built. The UI shows "Malipo ya ndani ya app yanakuja".
- Boosts: out of scope.

## Orders (payment outside Jengo)

| Status | Who moves it | Next |
| --- | --- | --- |
| `requested` | buyer picks a package (snapshot of price, formats, licence terms) | seller `accept` (may change price, note) or `decline`; either side `cancel`; expires after 14 days |
| `awaiting_payment` | seller accepted | buyer may tap "Nimelipa" (a time and note, not proof); seller taps "Nimepokea malipo, toa faili"; either side `cancel` or `dispute` |
| `granted` | seller released (or the package is free) | licence issued, files open; buyer taps "Nimepokea faili"; seller may mark "Nimerudisha pesa (nje ya app)" |
| `completed` | buyer confirmed | buyer may review once |
| `disputed` | either side reported a problem | admin resolves: continue, revoke, record refund or cancel |
| `refunded`, `revoked` | seller refund or admin | access closed, licence void |
| `declined`, `cancelled`, `expired` | | closed |

Every step writes `plan_order_events` and `plan_audit`, posts a system line in the plan chat
(`[[order]] <code> <event>` in `jengo_messages`, kind `plan_dm`), and notifies the other side.
Both sides see: "Malipo yanafanyika nje ya Jengo. Jengo haishikilii pesa wala haithibitishi
malipo." plus safety tips. No payment instructions or screenshots are stored.

Delivery: only clean files whose type matches the package formats; 5-minute signed links;
10 links per file per day; PDFs get a licence cover page and a "Licensed to" mark (cached per
order in the private bucket). The licence certificate is a PDF; anyone can check a number at
`/plans/licence` (initials only).

## Progress log
- Step 0 done.
- Phase A backend: `backend/app/plans/` (config, rules, files, store, api), SQL `backend/scripts/plans.sql`, tests `backend/scripts/test_plans.py` (in-memory store and mock storage), SQL tests `backend/scripts/test_plans_sql.py` (throwaway local PostgreSQL), local demo `backend/scripts/seed_plans.py` (refuses unless `DEBUG=true`).
- Phase A frontend: routes `/plans`, `/plans/[id]`, `/plans/new`, `/plans/mine`, `/plans/request`, `/plans/requests`, `/plans/takedown`, `/designers`, `/designers/[id]`, `/designers/me`, `/admin/plans`; Home tile, drawer link, search suggestion and the plot-page block, all behind the flag. When the flag is off, `next.config.ts` redirects every Ramani route to `/home`.

## Progress log (off-app Phase B)
- Backend: `orders.py`, `reviews.py`, `licence.py`, `payments.py`, SQL `plans_orders.sql`, tests `backend/scripts/test_plan_orders.py` plus new cases in `test_plans_sql.py` (additive-only check, constraints, parallel release).
- Frontend: orders list and detail, order sheet, review sheet and list, stars, saved, compare, licence check, admin Orders and Reviews tabs, chat system lines, seller analytics, OG tags, WhatsApp share, "Omba bei ya vifaa" (prefills the materials quote form on the next materials listing).
- Checked in a browser at 360/390/430 px, light and dark, flag on against the local seed server: buyer, seller, custom request, review, dispute and admin journeys. With the flag off every Ramani route redirects home and Home shows nothing new.

## Category entry points (audit, 9 Dec 2026)

| Screen | Ramani | Note |
| --- | --- | --- |
| Home tiles | yes | "Plans" tile before Jobs |
| "All" category sheet | yes | "House plans" row |
| "+" chooser (`/weka-tangazo` step 1) | yes (added) | card opens the plan wizard directly |
| Post wizard steps 2-5 | excluded | listing-only steps; plans use `/plans/new` |
| Search suggestions and synonyms | yes | plan words suggest `/plans` |
| Search results (`/search`) | yes (added) | "Ramani" chip and plan-search card |
| Listing filters (filter sheet, category chips) | excluded | plans have their own filters on `/plans` |
| Drawer | yes | "House plans" |
| My posts (`/mypost`) | yes (added) | "Ramani zangu" card |
| Favorites (`/favorites`) | yes (added) | "Ramani ulizohifadhi" card |
| Notifications | yes | plan orders, requests and reviews ping the inbox; chat lines in Messages |
| Admin | yes | `/admin` links to the Ramani queue (`/admin/plans`) |
| Legacy category pages (`/nyumba`, `/maduka`, `/godown`, `/vifaa`, `/airbnb`) | excluded | listing categories only |
| "Omba ramani maalum" | under `/plans` only | buyer action |

## Navigation (9 Dec 2026)

Bug: after leaving Ramani, the Home tab (and back from Profile, Chat or Reels) returned to `/plans`.
Root cause: `src/components/BottomNav.tsx` kept a per-tab "last page" in `sessionStorage` (`jengo_tab_stack`). Every path that was not a tab, `/plans` included, was filed under the Home tab, so tapping Home restored `/plans`. Back arrows written as `<Link href="/home">` and Ramani back buttons that pushed `/plans` added extra history entries that the system back then replayed.

Rules now (`src/lib/navigation.ts`):
- The only fallback is `/home`. Nothing remembers the last section; the in-memory trail starts fresh on each load.
- Bottom-nav tabs and drawer items do not stack history: from Home they push, elsewhere they replace. Back on Reels, Chat or Profile goes Home (`NavTrail`). Tapping Home always lands on `/home`; tapping the active tab scrolls to the top.
- Back buttons (`goBack`, `BackLink`) use history only when the previous entry was opened inside the app this session; otherwise they go to `/home`.
- The login return (`jengo_return`) is a same-origin path set by the login flow and cleared after use.

E2E tests: `frontend/e2e/*.spec.ts` (`npm run test:e2e`, see `playwright.config.ts`).

## How to run locally (no production data)
```
cd backend && DEBUG=true venv/bin/python -m scripts.seed_plans --port 8000
cd frontend && NEXT_PUBLIC_PLANS_ENABLED=true NEXT_PUBLIC_API_URL=http://127.0.0.1:8000 npm run build && npx next start -p 3000
```
To sign in, set localStorage `jengo_token` and `jengo_user` to a demo user (`demo-buyer`, `demo-asha`, `demo-baraka`, `demo-admin`).

Tests:
```
cd backend && venv/bin/python -m unittest scripts.test_plans scripts.test_plan_orders scripts.test_plans_sql
cd frontend && npm test
```

## Deploy order
Follow [ramani-deploy-runbook.md](ramani-deploy-runbook.md): backup and staging first, backend with flags off, `plans.sql` then `plans_hardening.sql`, read-only smoke tests, backend flag, then frontend flag and rebuild. It also covers buckets, environment variable names, the scanner, monitoring and rollback.

Legal texts and questions for a lawyer and AQRB: [ramani-legal-review.md](ramani-legal-review.md).

## Known limits and remaining work
- In-app payments are not built; a provider can be added behind `PaymentProvider`.
- Notifications are live pushes (MQTT) plus chat lines; there is no SMS or e-mail.
- Only PDFs are stamped. DWG, DXF, images and archives are delivered as uploaded.
- The licence PDF uses the bundled ASCII font: accents in names are folded (Ñ becomes N).
- The compare list lives on the device (per signed-in person), not on the server.
- Without a scanner (`CLAMD_HOST` or `set_scanner`) in `required` mode, deliverables, PDF attachments and registration PDFs wait for an admin in the Files tab.
- Covers and gallery images are marked clean because the served bytes are rebuilt from pixels; the original is still scanned when a scanner exists.
- EXIF/GPS is removed from images only. PDF metadata (author, software) is kept.
- An inquiry counts once per buyer, plan, channel and day.
- Rate limits key on the IP the backend sees; behind a proxy, uvicorn needs `--proxy-headers`.
- Blocking applies to plan chats only; the app has no general block list yet.
- Legal texts in `src/lib/plans/copy.ts` need review by a lawyer, and the signer rules by AQRB/ERB.
