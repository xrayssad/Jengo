# Ramani deploy runbook

How to switch on Ramani (house plans and designer profiles) in production, and how to switch it off again. Background is in [ramani-feature.md](ramani-feature.md).

Nothing in this file has been run against production. Every step is for a person with production access, done in order, with a second person checking.

Since 9 Dec 2026 Ramani is on by default. `PLANS_ENABLED` (backend) and `NEXT_PUBLIC_PLANS_ENABLED` (frontend) are kill switches: they are on unless set to `false`. With both set to `false`:
- the API answers 404 on every Ramani route;
- the app shows no tile, drawer link or search suggestion;
- `next.config.ts` redirects every Ramani page to `/home`.

## 0. Names used here

**Environment variables.** Names only. The values live in the hosting dashboards.

| Name | Where | Value at launch | Notes |
|---|---|---|---|
| `PLANS_ENABLED` | backend | `true` in step 5 | Master switch for the API. |
| `PLANS_PAYMENTS_ENABLED` | backend | unset (false) | In-app payments are not built. Orders are paid outside Jengo. |
| `PUBLIC_APP_URL` | backend | optional | Used in the licence PDF's verify link. Defaults to `https://jengo-pi.vercel.app`. |
| `DUPLICATE_PREVIEW_CHECK` | backend | on by default | Compares preview hashes to spot re-uploaded designs. |
| `SCANNER_MODE` | backend | `required` | `required`, `optional` or `disabled`. Defaults to `required` unless `DEBUG` is on. Never `disabled` in production. |
| `CLAMD_HOST` | backend | your clamd host | Turns on the built-in ClamAV scanner. |
| `CLAMD_PORT` | backend | `3310` | Optional. Defaults to 3310. |
| `DEBUG` | backend | unset | Must be off in production. It relaxes the scanner default and allows the demo seed. |
| `SUPABASE_URL` | backend | existing | Unchanged. |
| `SUPABASE_SERVICE_ROLE_KEY` | backend | existing | Unchanged. The Ramani database functions are granted to service_role only. |
| `SUPABASE_ANON_KEY` | backend | existing | Unchanged. |
| `NEXT_PUBLIC_PLANS_ENABLED` | frontend (build time) | `true` in step 6 | Needs a rebuild. |

**Storage buckets** (Supabase Storage):

| Bucket | Access | Holds |
|---|---|---|
| `plan-previews` | public | Covers and gallery images, re-encoded on the server and watermarked. Designer avatars and portfolio images. |
| `plan-files` | **private** | Deliverables (PDF, DWG, DXF, ZIP), request attachments, registration documents. Served only through 5-minute signed links. |

**SQL files**, applied in this order:
1. `backend/scripts/plans.sql`: tables, indexes and RLS.
2. `backend/scripts/plans_hardening.sql`: attachment table, scan columns, atomic counter and throttle functions, blocks.
3. `backend/scripts/plans_orders.sql`: orders, order events, reviews, saved designers, two request columns.

All three are additive (no drop, truncate or delete) and can be run again safely.

## 1. Pre-flight

1. **Backup.** Take a database backup or point-in-time snapshot in the Supabase dashboard. Write down its time. Check that a restore point exists after any earlier Ramani attempt.
2. **Staging first.** Run steps 2 to 7 on a staging project, or a Supabase branch, with a copy of the schema. Do not continue until staging passes section 4.
3. **Dry-run review of the SQL.** Read both files with a second person. Things to check:
   - `plans_hardening.sql` no longer drops the old `sketch_url` column; it is left in place, unused.
   - The unique index on `plan_inquiries` (one row per buyer, plan, channel and day) fails if old rows break that rule. This query must return no rows:

     ```sql
     select plan_id, buyer_id, channel, (created_at at time zone 'UTC')::date, count(*)
     from public.plan_inquiries group by 1, 2, 3, 4 having count(*) > 1;  -- only if plans.sql was applied before
     ```

     If it returns rows, decide with the product owner which rows to keep before you go on.
   - The plan chat writes to the existing `jengo_messages` table with `kind = 'plan_dm'` and `listing_id`/`booking_id` set to null. Make sure no constraint rejects that:

     ```sql
     select conname, pg_get_constraintdef(oid) from pg_constraint
     where conrelid = 'public.jengo_messages'::regclass and contype in ('c', 'f');
     ```

     If a CHECK lists the allowed `kind` values, or requires `listing_id`/`booking_id`, extend it in a reviewed migration before step 5.
4. **Scanner ready.** Decide how files will be scanned (see section 7). With `SCANNER_MODE=required` and no scanner, uploads still work, but deliverables, PDF attachments and registration PDFs wait in the admin quarantine queue until someone clears them by hand.
5. **Admins.** At least one account has `profiles.role = 'admin'` and can sign in.
6. **Proxy headers.** Rate limits use the client IP the backend sees. Behind a proxy or load balancer, run uvicorn with `--proxy-headers` and the proxy's address in `--forwarded-allow-ips`. Otherwise every user shares one IP bucket. Check this on staging: two devices should not share a limit.

## 2. Backend code, flags OFF

1. Deploy the backend from `main` with `PLANS_ENABLED` unset.
2. Install requirements. Ramani adds `Pillow` and `pypdfium2`.
3. Check that the existing app still works: home, a listing, chat and login.
4. `curl -s -o /dev/null -w '%{http_code}' https://<api>/plans` must return `404`, because the flag is still off.

## 3. Database and storage

1. Open the Supabase SQL editor and run `backend/scripts/plans.sql`.
2. Run `backend/scripts/plans_hardening.sql`.
3. Run `backend/scripts/plans_orders.sql`.
4. Check the result:

   ```sql
   select proname from pg_proc where proname like 'plan\_%' order by 1;
   -- expect: plan_record_inquiry, plan_record_view, plan_set_saved, plan_take_download, plan_throttle_hit
   select has_function_privilege('anon', 'public.plan_record_view(uuid,text,integer)', 'execute');  -- must be false
   select relname, relrowsecurity from pg_class where relname like 'plan%' and relkind = 'r';     -- all true
   select relname, relrowsecurity from pg_class where relname = 'designer_saves';                 -- true
   ```

5. Create the buckets: `plan-previews` as **public** and `plan-files` as **private**. Do not add public read policies to `plan-files`. The backend reads and writes it with the service role and gives users signed links only.

## 4. Read-only smoke tests (flag still OFF)

1. The existing app works exactly as before: home, search, a listing, messages, the drawer (light and dark) and posting an ad.
2. `/plans` on the web redirects to `/home`. The API's `/plans` returns 404.
3. Backend logs show no new errors.

## 5. Backend flag ON

1. Set `PLANS_ENABLED=true` and `SCANNER_MODE=required`. Set `CLAMD_HOST`/`CLAMD_PORT` if you use ClamAV. Leave `PLANS_PAYMENTS_ENABLED` unset.
2. Restart the backend.
3. `GET /plans` returns 200 with an empty list. `GET /admin/plans/scans` as an admin shows `mode: required` and the scanner name (`clamav`, or empty if none).
4. The web app still hides Ramani, because the frontend flag is off. Users see no change.

## 6. Frontend flag ON

1. Set `NEXT_PUBLIC_PLANS_ENABLED=true` in the frontend build environment.
2. Rebuild and redeploy. The value is baked in at build time, so restarting is not enough.
3. Smoke test with a test account. Do not use real customers' data.
   - The home tile and the drawer link show.
   - A designer can create a draft, upload a cover and add a deliverable. The deliverable shows "Faili inakaguliwa" until it is scanned.
   - A buyer can send a plan request with a photo and open their own attachment.
   - A designer who matches the request can open the attachment. An unrelated account cannot: the API returns 404.
   - "Uliza bei" opens the chat with the plan card. The seller sees it in Messages and can reply.
   - Blocking stops messages both ways.
   - The admin desk lists registrations, reports and the Files (quarantine) tab.

## 7. Plugging in a scanner

The backend asks `app.plans.files.scan()` for every private upload. It returns `clean`, `rejected` or `pending`. The mode decides what happens when no scanner answers:

| Mode | Scanner answers | No scanner, or it is down |
|---|---|---|
| `required` | Its verdict | `pending`. The file is stored privately but never delivered. An admin can rescan or decide in the Files tab. |
| `optional` | Its verdict | `clean`, with the note "no scanner configured" or "scanner unavailable". Use only for development. |
| `disabled` | Not asked | `clean`. Local development only. |

Content checks always run, whatever the mode:
- type allow-list and magic bytes;
- PDF active content (JavaScript, launch actions, embedded files, XFA), including compressed streams and `#xx`-escaped names;
- archive rules (no executables, no nested archives, symlinks, path traversal or encryption; caps on entry count, depth, total size and compression ratio);
- image pixel caps.

Covers and gallery images are re-encoded from pixels on the server, so the bytes served publicly never come from the upload as-is.

**ClamAV (built in).**
1. Run `clamd` where the backend can reach it on a private network, for example a sidecar container or a small VM. Keep its signatures fresh with `freshclam`.
2. Set `CLAMD_HOST`, and `CLAMD_PORT` if it is not 3310. Restart the backend.
3. Check that the admin Files tab shows the scanner `clamav`.
4. Upload the EICAR test file on staging; it must be refused with "The file did not pass the safety scan".

**A cloud scanning API.** Subclass `app.plans.files.Scanner`: set `name` and write `scan(data, filename)` that returns `"clean"` or `"rejected"`. Raise `ScannerUnavailable` when the service cannot be reached or gives no clear answer; in `required` mode the file then waits in quarantine. Register it once at startup:

```python
from app.plans import files
files.set_scanner(MyCloudScanner())
```

A plain function `fn(data, filename)` returning `True`/`False` (or `"clean"`/`"rejected"`) is accepted too. Do not send personal documents to a third-party scanner until the data-processing terms are agreed (see the legal review pack).

## 8. Monitoring (first two weeks)

- **Logs.** Search for these messages. None of them contain personal data:
  - `plan throttle store unavailable`: the database throttle failed, and limits fell back to per-process memory.
  - `plan file scanner unavailable`: the scanner was unreachable, and files went to quarantine.
  - `plan audit write failed`
  - `plan chat notify failed`
- **429 rate.** Look for many 429 answers on `/plans/*` routes from one IP. A sudden flood can be a carrier NAT, so see the limits in `backend/app/plans/config.py` (`RATE_LIMITS`).
- **Quarantine queue.** Check the admin Files tab daily. A growing queue means the scanner is down or missing.
- **Tables.** Watch the size of `plan_throttle`. Each hit has a 1% chance of deleting rows older than 2 days, so it should stay small. Watch `plan_view_marks` growth as well.
- **Reports.** Review reports in `/admin/plans` daily: copyright, copied design, scam, harassment.

## 9. Rollback

Turn the flags off first. That alone hides the feature and is fully reversible.

1. Set `NEXT_PUBLIC_PLANS_ENABLED=false`, then rebuild and redeploy the frontend. Ramani pages redirect to `/home`.
2. Set `PLANS_ENABLED=false` on the backend and restart. Every Ramani route returns 404.
3. Leave the tables, functions and buckets in place. They do nothing while the flags are off, and they keep the designers' uploads and the audit trail.

**Reversing the migrations.** Do this only if the product owner decides to remove Ramani for good, and only after exporting the data.
- Write down-scripts from the `create` statements: drop the functions `plan_*`, then the tables. Drop the `plan_*` tables in reverse order of creation, and take `plan_request_files`, `plan_view_marks`, `plan_throttle` and `plan_blocks` from the hardening file. Remove the `plan_dm` rows from `jengo_messages`.
- **Do not reverse** if:
  - designers have uploaded work, or buyers have sent requests or messages, and nobody has exported them (the uploads are the designers' property);
  - any takedown or report is still open. The audit trail may be needed as evidence;
  - you are reacting to a bug. The flags already contain it.
- The `sketch_url` column dropped by the hardening script cannot come back with its data except from the backup in pre-flight step 1.

## 10. Post-launch checklist

- [ ] `SCANNER_MODE` is `required` in production and the admin Files tab shows the expected scanner.
- [ ] EICAR (on staging) is refused, and a clean PDF passes.
- [ ] Rate limits: each limited action returns 429 with a `Retry-After` header, and the app shows the Swahili message "Umejaribu mara nyingi…". Two different phones are not limited together (proxy headers).
- [ ] Signed links expire. A request-attachment or deliverable link opened after 5 minutes fails.
- [ ] `plan-files` has no public policy, and a direct object URL without a signature fails.
- [ ] Logs carry no personal data. Ramani log lines contain only actions and ids: no phone numbers, file names or message text.
- [ ] Photos uploaded to requests have no EXIF/GPS. Download one and check with `exiftool`.
- [ ] Blocking and reporting work in the plan chat.
- [ ] `PLANS_PAYMENTS_ENABLED` is still off.
- [ ] Legal texts are reviewed (see [ramani-legal-review.md](ramani-legal-review.md)) before marketing the feature.
