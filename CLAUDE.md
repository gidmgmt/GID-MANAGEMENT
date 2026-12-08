# GID Management System: rules for the Claude developer team

This repository is the **GID Management System**, a company management web app for **Green In Design (GID)**, a construction company in Phnom Penh, Cambodia (structure, architecture, MEP, ELV; about 45 staff).
The owner is **Jack** (project/technical coordination). He does not write code. Explain things in plain words, short, no jargon.

Live site: https://gidmgmt.github.io/GID-MANAGEMENT/ (GitHub Pages, deploys from `main` about 1 minute after a push).
Database: Supabase project `bsqbdfpgsrsostronjyv` (use the Supabase connector; never a password).

## The team (in `.claude/agents/`)
The main session is the **team lead**: it talks to Jack, plans, splits work, reviews, merges and deploys. It delegates to:

| Agent | Does | Edits files? |
|---|---|---|
| `gid-frontend-dev` | New screens and changes in `app.js`, `styles.css`, `index.html` | yes |
| `gid-database-dev` | Supabase tables, `supabase/update-vNN.sql`, RLS, triggers, Telegram alerts | yes (SQL files); runs SQL only when the lead asks |
| `gid-khmer-ux` | Khmer translations (`i18n-km.js`), phone layout, wording for site workers | yes |
| `gid-qa-tester` | Writes and runs Playwright tests in `tests/`, reports bugs with steps | tests only, never app files |
| `gid-security-reviewer` | Reviews every change before deploy: secrets, permissions, data leaks | no (read-only) |

Typical flow for a feature: lead plans → (optional) mock-up screenshots for Jack → frontend + database + khmer work → qa-tester runs `tests/smoke.py`, `tests/workflows.py` and a test for the new feature → security-reviewer → lead deploys → lead reports to Jack.
Give each agent a precise brief: the files, the business rule, the roles involved and what "done" means. Agents running at the same time must not edit the same file.

## Hard rules (everyone)
- **Never put secrets in any file, commit, chat or memory**: no Telegram bot token, no Supabase database password, no `service_role` key. The bot token lives only in Supabase `private.settings`. `config.js` holds only the public URL and anon key.
- **Two kinds of data (v26):** staff accounts use the real shared database (pilot, real company data); the demo passkey runs on sample data in the browser only (local mode). Never load demo data into the shared database, and never let Reset demo touch it.
- **Database lock (v26):** every public table allows only requests carrying a valid `x-gid-session` header (`public.gid_req_staff()`). Per-role row rules are still in the app only; tightening them in the database, and storage (photo) rules, are the next security steps.
- Do not delete staff or data: use soft delete (`left_on`, status changes). Keep history. **Only exception (v46, decided by Jack):** Settings → Close-out, where the MD / System Admin delete a project archived 1 year+ or a year 2+ years old, after exporting its package (`gid_closeout_project` / `gid_closeout_year`).
- Before any push: check that nobody changed `main` since your last pull (`git fetch`, compare); never overwrite Jack's own uploads (for example `splash-particles.js`, the particle intro, came from him).
- Do not commit test output, screenshots or `tests/.libs/`.
- Ask Jack before changing a business rule (who approves what). Fix bugs without asking.

## How the app is built
Plain HTML/JS, no build step. Files:
- `index.html`: start screen with three tabs (Sign in · Create account · Demo passkey), particle intro, loads the scripts. Accounts: see `docs/AUTH-SPEC.md` (private.accounts / private.sessions, `gid_*` functions, `authRpc()` in app.js, `window.GID_AUTH`).
- `config.js`: `window.GID_CONFIG = { SUPABASE_URL, SUPABASE_ANON_KEY }`. Empty values = **local mode** (localStorage `gid-demo-v6`, used by all tests).
- `data.js`: `GID.TABLES` (every table and column → also drives `tools/gen-sql.js`), `GID.PERMS` (module × user group → none/view/own/edit/approve/admin), seed data (`seed()`), staff list with groups and tags (MD, PM, SITEMGR, HEAD, QAQC, DOC, HR, PROC, SYSADMIN, BACKUPADMIN…).
- `app.js` (~6k lines, one IIFE):
  - `SCREENS.<route>(u)` returns HTML for `#route`; `NAV` = `[route, label, module, group]`; `can(u, module, level)`.
  - UI helpers: `formModal(title, fields, onSubmit, submitLabel, opts)` (`opts.onReady`, `opts.extraHtml`), `detail()`, `openModal()`, `btn()`, `act()` (data-act click handlers), `table()`, `tabs()`, `toast()`.
  - Data: `save()`, `patch()`, `Store.insert/update`, `byId()`, `nextNo()` / `nextCode()` for numbers.
  - Requests: `approversFor()`, `decide()`.
  - Alerts: `NOTE_MODULE`, `NOTE_ICON`, `directRecipients()` → `notifications` table → Supabase trigger `notify_telegram` → Telegram.
  - Dates: always local Phnom Penh dates (`today()`, `dateInPP()`), never `toISOString().slice(0,10)`.
  - PDFs: `makePdf()` with English and Khmer labels.
- Settings (v43): `SCREENS.admin` = `settingsTiles()` + `tabs("settings")` (overview · ann · perm · devices · log · files) for `isAdminPage` users; `#admin/<tab>` opens a tab; `auditCard()` has search, filters and CSV. HR/QS keep the short page.
- `help.js` + `help/`: help videos (v41). `GID_HELP.chapters` lists the 17 chapters (file names must match `help/GID-Help-NN-<slug>.mp4` and `.jpg`); `GID_HELP.open(nos, start)` is the player. Sign-in link plays chapters 2 and 3; `SCREENS.help` shows all. Videos are made outside the repo (recorded from the demo with live permissions) and copied in small (about 2 MB).
- `i18n.js` + `i18n-km.js`: Khmer by exact string plus regex patterns `[regex, (m, tr) => …]`. Every new English UI string needs a Khmer entry.
- `styles.css`: light and dark (`html[data-theme="dark"]`), phone breakpoint 640px. Wide tables inside windows go in `<div class="tscroll">`.
- `supabase/`:
  - `schema.sql`: full schema, regenerate with `node tools/gen-sql.js`.
  - `update-vNN.sql`: one safe upgrade file per version, using `if not exists`.
  - `telegram-setup.sql`: placeholder token only.

## Testing (required before every deploy)
```
npm install --prefix tests/.libs jspdf html2canvas xlsx@0.18.5 jszip@3.10.1 @fontsource/noto-sans-khmer @fontsource/plus-jakarta-sans   # once, optional (PDFs/fonts)
python3 tests/smoke.py       # every screen × 13 roles × desktop/phone × English/Khmer-dark, plus key permission rules
python3 tests/workflows.py   # variations, subcontractor payments, retention, test sheets, handover
```
Use `tests/harness.py` (`new_context`, `login(pg, staff_id, route)`) for new tests. It runs offline in local mode, never touches Supabase, and opens the app as a remembered device, so **nobody needs the passkey for testing**. Never ask Jack for the passkey or write it anywhere.
Staff ids: s01 MD (also System Admin) · s02 Senior PM · s03–s05 PM · s06 Senior Site Engineer (former Site Manager) · s07–s17 site engineers · s18 Head of Design · s19–s27 design · s28 structural · s29 QA/QC · s30 Document Engineer (backup admin) · s31–s33 QS (s33 System Admin) · s34–s38 Finance · s35 HR · s39 Procurement · s40 Admin · s41 Ass. Accountant · s42 Ass. Procurement · s43 Cleaner (no access) · s44 Structural Design (ENG) · s45 Intern site engineer. Left: s25, s37.

## Deploying (lead only)
1. All tests pass; security review done.
2. Run `node tools/bump-version.js NN` (so phones load the new files by themselves). Bump the version notes in `SETUP.md` ("Version NN" section, plain words). If the database changes: add `supabase/update-vNN.sql`, run it on Supabase with the connector (`execute_sql`), verify, then regenerate `schema.sql`.
3. `git fetch` and confirm `origin/main` is what you last pulled, then commit with a clear message and push to `main`.
4. Wait about 1 minute and check the live site serves the new files.
5. Tell Jack in plain words: what changed, what to tell staff, whether to press **Reset demo** (only the System Admin, once; it wipes everyone's test data).

## Business rules (keep them true)
- Requests: Material/Purchase/Payment → PM → QS → MD (only USD 500+) → Procurement/Finance. v35 (asked by Jack): the reviewer at the current step of a Material/Purchase request (PM, QS, MD, Procurement; the MD any time) can type or change item unit rates (`editRates` in app.js); the amount is recalculated, the change goes to History, and the MD step is added if the total reaches USD 500. Petty cash → PM → MD (500+) → Finance. Leave → line manager → HR. Overtime → line manager. Line manager: site staff → project PM; office teams → department head. A PO cannot exceed the approved amount. v51 (asked by Jack): QS, the MD and the System Admin may also do the Procurement/Store step (`procMon` in `canDecideReq`), set unit rates there, and QS may confirm PO deliveries; the alert still goes to Procurement.
- Site reports: Morning (late after 09:00), End of day (photos required), Overtime; GPS within 200 m of the site pin; date is always today; offline queue. v33: the person who sent a report can edit it (Edit report) but never its location, project, date, session or send time (the database trigger `daily_reports_keep_place` keeps them); a reviewed report goes back to Submitted when edited. Send always reads the values on the screen. v34: on Send (option ticked by default, only if Telegram is linked) the gid-files route /report-telegram sends the report to the reporter's own Telegram chat in the client-group layout (`supabase/functions/gid-files/report_text.js`) with the photos as albums; only the author can trigger it; the bot key is read only by the helper. v37 (asked by Jack): anyone signed in can press Send to my Telegram on a site report (always to the caller's own chat); the sender, QS and the MD can Edit report (`canEditReport`), location/project/date/session still locked. v38 (asked by Jack): QS and the MD have the Site report button; design reports: Mark reviewed by Head of Design, QS, MD, PM of a project in it; Send to my Telegram on design reports and on My daily work (`designText` in report_text.js, grouped by project, `- item = N%`); designers add their own tasks with a project in My daily work (saved as their task); New task can pick any designer (`taskPeople`). v39 (asked by Jack): a designer who is not Head of Design gives tasks only to himself (`selfTasksOnly`); a task's project is a company project or a typed name (`tasks.project_name`, `taskProj`), also for own tasks in My daily work; QS can Mark reviewed on site reports. v53 (asked by Jack): My daily work = the design team's Telegram form (`newDesignDaily`, `designMetaHtml`): blocks per project, entries carry disc/area/rev, `daily_reports.design_meta` = [{project_id, project_name, stage, next, issue}], tomorrow plan in `plan`; `designText` in report_text.js prints it (older reports keep the old layout); hours are kept but never sent to Telegram. v49: /report-telegram fetches all photos in parallel before sending, then text + album back to back; one send per tap (`TG_BUSY` in app.js) and a 2-minute server guard per report+person+content (`public.tg_send_lock`, service role only). Sign out removes the device id; a fresh sign-in (`gid-fresh-signin` in sessionStorage) replaces a stale "signed out" device id instead of kicking. v57 (asked by Jack): the Site report project list = My projects, Other company projects (`allActiveProjects`), then "Other project (type the name)" (`OTHER_PROJECT`, box `.sd-pn`) saved as `project_id` "" + `daily_reports.project_name`; `repLabel(r)` / `repP(d)` show the typed name; the sender always sees his own reports. v42 (asked by Jack): a site report cannot be sent with No location (phone location off or refused); Send opens `locHelp()` (iPhone/Android steps, Try again). Away from site still sends with a reason.
- Documents: Draft → In review (PDF required) → Approved (Head of Design / Engineering) → Issued (Document Engineer / System Admin); one number per project; newest revision wins.
- VO: Raised → Priced (QS) → PM checked → MD approves price → Sent to client → Client approved (signed copy) → In claim.
- Subcontractors: Claimed → QS checked (certified ≤ claimed; retention by contract %, 0% allowed) → PM approved (creates bill) → Paid by Finance. Retention released by bill.
- IPC: Draft → QS checked → PM verified → MD approved → Invoiced → Paid.
- Devices: only the System Admin and backup admin can sign devices out.
- Accounts: only the System Admin / backup admin remove disabled or rejected accounts (soft: removed_at, login freed). Forgot password sends a temporary password to the System Admin (email via Resend key in private.settings, and Telegram); the old password works until the temporary one is used.
- Project settings (v45, asked by Jack): `projectSettings(p)` edits name, client, city, dates, contract value and the site pin; allowed for the MD, QS, System Admin and the project's PM (`canEditProject`, set by Jack 5 Dec); only MD / System Admin change the PM (`canChangePM`). v48 (approved by Jack): the same people can correct the name part of the project code (`codePreviewHtml`, `wireCodePreview`, `codeWith`); the number never changes; an old-style code (e.g. DEMO-101) stays unless the short name is edited, then it gets GID-<NAME>-<next number>.
- Projects: only Completed projects are archived (archived_on), by the project PM, MD or System Admin; restore any time (not after close-out).
- Close-out (v46, asked and approved by Jack): Settings → Close-out (`closeoutCard`, `closeoutWizard`), MD and System Admin only (`canCloseout`; the database checks again in `private.gid_can_closeout`). Export package = record book PDF (`makePdf` with `returnBlob`) + Excel (SheetJS) + restore JSON + READ ME + photos, to Google Drive (`/upload`, folder Archive/<year>/<name>) and/or a ZIP (JSZip). Delete after 4 steps (export, check, type code + reason, last check). Projects: 1 year archived; years: 2+ years old. Stock moves deleted are replaced by one "Carried forward" line per item and store; a site store still holding stock blocks it. Deleted projects keep their row (status Removed, removed_at, package_ref).
- Dashboard (v47, approved by Jack): map box = satellite photo map (`satMap`: Leaflet 1.9.4 from cdnjs + Esri World Imagery tiles, labels only to zoom 12, site zoom 16 with a small pin, background preload of each project's site tiles); the SVG map stays as the offline fallback. Layout = 9 boxes in 5 rows (`dTab` boxes with tabs: Requests, Sites and projects). Tests route Leaflet locally and never fetch tiles.
- Announcements: System Admin, backup admin, MD and HR can send.
- Decided by Jack (v33): **sign in once**. No daily 03:00 sign-out; a session ends only when the person signs out, the System Admin signs the device out, or the account is disabled. New versions load by themselves: every deploy runs `node tools/bump-version.js NN` (index.html `?v=` and version.json); the app reloads when no window is open and keeps the sign-in.
- Decided by Jack (v23):
  - VO "PM checked": only the PM of that VO's project does it (not the MD; the MD still approves the price at the next step). Nobody does two checks in a row on the same VO.
  - Marking bills, payments, invoices and subcontractor payments as Paid: Finance staff only (Finance group). Not Procurement, Admin or the System Admin.
  - A PM acts only on their own projects (the project's PM, or listed as PM in its team): approve the PM step of requests, verify IPCs, approve subcontractor payments, confirm deliveries, PM-check VOs, manage the team. The MD can act on all projects.
  - Nobody approves their own drawing: the person who created the revision cannot approve it; another approver (Head of Design / Engineering, or the MD) must. The Document Engineer can still issue.
  - QA/QC: anyone with QA/QC access may raise defects and inspections, but only the QA/QC inspector (QAQC tag), the PM of that project or the MD may pass, fail or close them.
- Decided by Jack (v29):
  - Budget = the project's BOQ sections (cost_lines: category = section, budget = amount), set and updated by QS or the MD; standard sections Preliminaries, Structure works, Architectural works, MEP, ELV, Landscape, or their own names. Actual comes from Finance bills; Committed = POs not billed; requests, POs, subcontracts and expenses are booked to a section.
  - QS adds expenses (amount, section, paid to, note) → a Finance bill. Every PO needs a project; Finance → Project expenses filters by project, supplier, subcontractor.
  - PMs see only their own projects unless the Settings switch (System Admin, MD, QS) says all. The Site Manager role is gone: Eng Phea is a Senior Site Engineer.
  - MD and QS can give out tasks; PM of the project, MD and QS assign subcontractors (not Finance).
  - Numbers are checked by the database on save (`private.gid_number`); project codes GID-<NAME>-001 with one running number.
  - Big files go to the owner's OneDrive Personal through the Edge Function `gid-files` (Microsoft keys only in Supabase secrets MS_CLIENT_ID / MS_CLIENT_SECRET; OneDrive sign-in in private.settings). Records keep `od:<id>`; the app swaps it for a 30-minute signed link.
- Decided by Jack (v30): Azure is not available in Cambodia, so files go to **Google Drive** instead (same `gid-files` helper, `drive.file` permission only, secrets GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, sign-in in private.settings `gdrive_refresh`). Records keep `gd:<id>`. OneDrive code stays for a possible Microsoft 365 Business later.
- Decided by Jack (v32): the **MD is also System Admin** (tags MD,SYSADMIN) and may do every step himself with no exceptions (`boss(u)` in app.js): mark Paid, approve any request step, PM-check any VO or claim, approve his own drawing, check twice in a row. Everyone else keeps the v23 rules.
- Staff names (v52): `staff.name_km`; the app sets `I18N.names` (English → Khmer) on every render and i18n.js `doNames` swaps names in Khmer mode (also inside `notr` data, never in textareas or `.nonames`); Khmer PDFs via `I18N.kmNames`. The dashboard map list number is work progress (`em.mprog`).
- Report medals (v55, approved by Jack): `medalInfo(s)` counts working days on time in a row from `GID.MEDAL_START` (2026-12-08): site = Morning before 09:00 (not late) + End of day the same day; design = Design report with a project entry by 18:00 (Saturday 12:00). Sundays, holidays, approved leave skipped. Bronze 6 / Gold 26 / Crown 78 working days (`GID.MEDAL_TIERS`); the medal shown = level of the current streak (`avatarM`). `medalCheck()` (after render, winner's own app) inserts `medal_awards` (id md-<staff>-<tier>-<streak start>, guarded by `private.medal_awards_guard`) and one notification per active staff member (tbl medal_awards, Telegram heading 🏅); `medalPopup()` shows once (seen_at). Badge third card `streakCard`. Tests: harness sets `window.GID_MEDAL_START = '2999-01-01'` (no medals); `tests/test_v55_medals.py` sets its own. Role badge (v55, approved by Jack): `roleBadge(s)` GID logo after the name for MD, PM, QS (`roleBadgeOf`); gold = MD or tag GOLD (Hang Sokpanha, Taing Sivgech, Savath Sopharith), green = others; `roleBadgePill` on the badge front.
- Weekly client report (v58, approved by Jack): Daily report tab "Weekly (client)" (`weeklyTab`), one `weekly_reports` row per project and week (Mon–Sat, `weekMon`, `weekNo`); `weeklyDraft`/`weeklyFacts` build it from site reports, safety, inspections, defects; `weeklyEditor` (PM, the project's site engineers, QS, MD: `canWeekly`) updates project scopes progress; planned % from `scopes[].plan_start/plan_end` (`planDates`, `plannedOf`); photos = newest 6 of the week (always live); MD review (`md_reviewed_by`) visible only to the MD, "Approved by" on the sheet only after it; PDF `weeklyPdf` (EN/KM, footer without a generated date; lists over 6 items in two columns `.wr-cols`). v59 (asked by Jack): Remove = soft delete (`removed_at/by/reason`, `liveWeekly()` hides it) by `canRemoveWeekly` (MD any; others with `canWeekly` while not Sent to client). v60 (approved by Jack): Presentation button (`openPresentation`): 10 slides `SLIDE_KEYS` + own slides (k custom, title/text), tick/↑↓ kept in `weekly_reports.slides` (saved by `canWeekly`); PDF slides `slidesPdf` (html2canvas, `slideHtml`, 1280×720) and editable PowerPoint `slidesPptx` (pptxgenjs 3.12.0 from jsDelivr `PPTX_LIB`, harness serves it locally; folder entries removed with JSZip); cover plain green + logo watermark, no photo.
- Staff ID number (`staff_no`, e.g. GID-001): shown on the badge; HR, the MD and the System Admin change it (Edit form or the pencil on the badge); two active staff never share a number.
