# GID Management System

The company management web app of **Green In Design (GID)**, a construction company in Phnom Penh, Cambodia (structure, architecture, MEP and ELV).

**Open the app:** https://gidmgmt.github.io/GID-MANAGEMENT/

This is the live system, with real company data. Only staff with an approved account can open that data. The *Demo passkey* tab on the sign-in screen opens a separate demo with sample data, kept on that phone or computer only.

## Who uses it

About 45 staff: management, project managers, site engineers, architects and designers, engineers, quantity surveyors, finance, HR, procurement and administration. Each person sees only the pages and buttons their role allows. The app works on phones and computers, in English and Khmer, in light and dark mode.

## What it does

| Menu | Pages |
| --- | --- |
| Dashboard | Projects map, items that need attention, today's reports, money, S-curve |
| My work | My work, Chat, Schedule, Requests and approvals, Daily reports (site, design, weekly client report) |
| Projects | Projects and tasks, Site visits and site assessments, Documents and transmittals, QA/QC, Safety, Variations, Handover |
| Money & materials | Cost & Claims, Subcontractors, Procurement, Stock, Finance |
| Company | People and accounts, Settings |
| Help | Help videos |

Alerts arrive in the app, on Telegram and as pop-ups on the phone or computer. The app also opens without internet: it shows the last saved data, and most work is sent when the connection comes back. Orders, stock and payments need internet.

## How it is built

- **App:** plain HTML, CSS and JavaScript. There is no build step.
- **Database:** Supabase. Tables, access rules and staff sign-in are in `supabase/`.
- **Server helpers:** two Supabase Edge Functions. `gid-files` handles photos, PDFs, the payables sheet and report copies to Telegram; `gid-push` sends pop-ups.
- **Hosting:** GitHub Pages, from the `main` branch.

| Where | What |
| --- | --- |
| `index.html`, `login.js`, `login.css` | Start page and sign-in screen |
| `app.js`, `styles.css`, `map.js` | Screens, rules and look |
| `data.js` | Tables, user groups, standard permissions and the demo data |
| `config.js` | Public address and public key of the database |
| `i18n.js`, `i18n-km.js` | Khmer translation |
| `sw.js`, `manifest.webmanifest` | Offline mode, pop-ups and adding the app to the home screen |
| `help.js`, `help/` | Help videos |
| `supabase/` | Database files and the two server helpers |
| `tests/`, `tools/` | Automatic tests, version and database tools |
| `docs/` | Accounts, alerts and file storage guides |

## Set up and publish

[SETUP.md](SETUP.md) has the steps. In short:

- **Publish a change:** run the tests, run `node tools/bump-version.js NN`, add the version notes to `SETUP.md`, then push to `main`. GitHub Pages publishes it in about a minute and open apps update themselves.
- **Change the live database:** run a new `supabase/update-vNN.sql` file. **Never run `supabase/schema.sql` on the live database: it deletes the app tables first.**
- **Test:** `python3 tests/smoke.py` and `python3 tests/workflows.py` run on sample data and never touch the live system. See [tests/README.md](tests/README.md).

The working rules for developers, and the business rules the app must follow, are in [CLAUDE.md](CLAUDE.md).

## Android app

The Android app lives in this repository on its own branch, [`android-native`](https://github.com/gidmgmt/GID-MANAGEMENT/tree/android-native).

- The ready-to-install file is [`apk/GID.apk`](https://github.com/gidmgmt/GID-MANAGEMENT/blob/android-native/apk/GID.apk) on that branch. GitHub Actions builds and tests it after each code push to the branch.
- It shows the live web app inside its own window and adds pop-ups, the number on the app icon, camera and file saving. Changes to the web app reach it without a new APK.
- `android-build` holds the older app, which opened GID through Chrome.

On iPhone there is no separate app: open the link in Safari and choose **Share → Add to Home Screen**.

## Secrets

This repository is public. Never commit a password, the Telegram bot token, the Supabase `service_role` key or any other secret key. The key in `config.js` is the public one and is meant to be there.
