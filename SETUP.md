# GID Management System – Demo setup (free plans)

This folder is a working demo of all 12 modules (Phases 1 to 3, including Stock). It costs nothing to run on the free plans of Supabase and Netlify. **Use fake data only**: in the demo, anyone who has the link can see and change the data.

## What is in the folder

| File | What it is |
| --- | --- |
| `index.html` | The page that opens the app |
| `app.js` | All the screens, rules and workflows |
| `data.js` | Tables, user groups, permissions and the demo data (40 staff, 5 demo projects, 16 stock items in 4 stores) |
| `map.js` | The Cambodia map outline used on the dashboard |
| `styles.css` | Look and layout (computer and phone) |
| `config.js` | The only file you edit: your Supabase address and key |
| `supabase/schema.sql` | Creates the database tables in Supabase, including the Telegram sender |
| `supabase/telegram-setup.sql` | Puts your Telegram bot token into the database (Step 5) |
| `img/` | GID logos, app icons and the 40 staff photos from the org chart |
| `manifest.webmanifest` | Lets phones add the demo to the home screen like an app |

## Passkey

The demo opens with a passkey screen. The passkey is given to staff by the system admin. "Remember this device" keeps the phone or computer unlocked; the lock button next to DEMO (top of the menu) locks it again.

The passkey hides the demo from people who only have the link. It is not real security: the files can still be downloaded by someone who knows how. That is fine for fake demo data. The live system will use a proper login for each person.

**Change the passkey:** open https://emn178.github.io/online-tools/sha256.html, type the new passkey, copy the long result, open `index.html` in Notepad and paste it between the quotes of `PASS_HASH`. Upload the folder again. Everyone will be asked for the new passkey.

## Option A – try it on one device (2 minutes, no accounts)

1. Go to **app.netlify.com/drop** and sign up for free.
2. Drag the whole `gid-demo` folder onto the page.
3. Netlify gives you a link. Open it on your computer or phone.

The data is saved in that browser only. Each person who opens the link starts with their own copy of the demo data.

## Option B – shared demo with Supabase (about 20 minutes)

With this option, everyone uses the same data. For example, a site engineer raises a request on a phone and the PM approves it on a computer.

### Step 1 – Create the free Supabase project
1. Go to **supabase.com** and sign up (the Free plan).
2. Click **New project**. Name it `gid-demo` and pick the region closest to Cambodia (Singapore).
3. Choose a database password and save it somewhere safe. Wait about 2 minutes while the project is created.

### Step 2 – Create the tables

If you already set up an earlier version of the demo, run the new `schema.sql` again. This version adds the stock tables, and running it resets the demo data.

1. In your project, open **SQL Editor** from the left menu, then click **New query**.
2. Open `supabase/schema.sql` in Notepad, copy everything and paste it into the editor.
3. Click **Run**. The result should say "Success. No rows returned".

### Step 3 – Connect the app to Supabase
1. In Supabase, open **Project Settings → API** (or the **Connect** button at the top).
2. Copy the **Project URL** and the **anon / publishable key**. Do not use the `service_role` / secret key.
3. Open `config.js` in Notepad and paste the two values between the quotes:
   ```js
   window.GID_CONFIG = {
     SUPABASE_URL: "https://xxxxxxxx.supabase.co",
     SUPABASE_ANON_KEY: "eyJhbGciOi..."
   };
   ```
4. Save the file.

### Step 4 – Put it online with Netlify
1. Go to **app.netlify.com/drop** and drag the `gid-demo` folder onto the page.
2. Open the link Netlify gives you. The first time, it shows **Load demo data**; click it.
3. To give the site a better name, go to **Site configuration → Change site name** (for example `gid-demo.netlify.app`).
4. To publish changes later, open your site in Netlify, go to **Deploys**, and drag the folder again.

### Step 5 – Telegram alerts (about 10 minutes)

Every notification in the bell is also sent to the person's Telegram, with an **Open in GID** button that opens the request, report or PO directly. Telegram works with Supabase only (Option B). The bot token stays inside the database; the app and the public cannot read it.

**A. Create the GID bot (once, by the system admin)**
1. In Telegram, open **@BotFather** and send `/newbot`.
2. Give it a name, e.g. `GID Alerts`, and a username ending in `bot`, e.g. `GID_management_system_bot`.
3. BotFather replies with a **token** like `7712345678:AAH...`. Keep it secret; anyone with it can send messages as the bot.
4. Optional: send `/setuserpic` to BotFather and choose `img/logo-square.png` as the bot photo.

**B. Put the token into Supabase**
1. Make sure you ran the new `schema.sql` (Step 2).
2. Open `supabase/telegram-setup.sql` in Notepad. Replace only the token (the bot username and the demo link https://gidmgmt.github.io/GID-MANAGEMENT/ are already filled in).
3. Paste it into **SQL Editor → New query** and click **Run**. The last line should show `"ready": true`.
   (The token is kept if you run `schema.sql` again later.)

**C. Each person links their Telegram (1 minute each)**
1. In the demo, tap the bell → **Settings** → **Telegram alerts**.
2. Open the GID bot from the link there and press **Start** (a bot can only message people who pressed Start).
3. Open **@userinfobot** in Telegram, press Start, and copy the **Id** number it replies with.
4. Paste the number in the demo and press **Save**, then **Send test message**.

The admin can also fill in someone's Telegram ID from **People → (person) → Edit**.

**Check it in the app.** Bell → **Settings** → **Telegram alerts** shows a checklist: shared database connected, GID bot ready, your Telegram linked, and whether the last message was delivered. If Telegram refused a message, it says why in plain words (for example "press Start on the bot"). The system admin also sees **System health** at the top of **Settings**: database, bot, and how many staff have linked Telegram.

If a message does not arrive: check the person pressed Start on the GID bot, and that the ID is right. In Supabase, **SQL Editor** → `select status_code, content from net._http_response order by created desc limit 5;` shows Telegram's last replies.

## Reset the demo

The MD and the system admins see a red **Reset demo** button at the top of the menu (and in **Settings → Data**). It puts back the starting demo data: 40 staff, 5 demo projects and the sample records. You can keep everyone's Telegram link and the permission settings (both are ticked by default). With Supabase connected it resets the demo for everyone using the link.

## How to test

- Use **Acting as** at the top right to switch person. Each person sees their own home screen, menu and approvals.
- Suggested test: as **Chomreon Vathanak** (Site Engineer), raise a $900 Material request for DEMO-101. Then switch to **Kum Sophea** (PM) to approve, **Sovath Sopharith** (Senior QS) to check, **Phan Vibol** (MD) to approve, and **Park Vuthea** (Procurement) to issue the PO. Back as Chomreon Vathanak, confirm delivery. As **Sou Sophea** (Finance), mark it paid.
- Try a $120 request too. It skips the MD.
- **Material request with stock check:** as **Chomreon Vathanak**, choose New request → Material, add Gypsum board 100 and THHN wire 30. The form shows what comes from stock and what must be ordered. Approve it as Kum Sophea (PM), Sovath Sopharith (QS) and Phan Vibol (MD). Then as **Park Vuthea**, tap "Release stock and order": stock is issued and a PO is created only for the shortfall. When site confirms the delivery, the items go into the site store.
- **Daily reports:** site engineers send up to three reports per project per day: **Morning** (workers arrived, plan for today, safety briefing), **End of day at 5 PM** (workers by trade, work done, issues, plan for tomorrow, captioned photos) and **Overtime** (start and end time, workers, reason, work done, photos). After sending, or from any report, tap **PDF in English** or **PDF ជាភាសាខ្មែរ** to download the photo report. Designers (for example **Oung Russy**) use "My daily work" to log hours and progress on their own drawings and tasks. The MD sees both on the dashboard.
- **Drawings:** designers only see the projects their PM assigned them to (Projects → open a project → Assign people). They upload the PDF, update progress, then send for review.
- **Stock:** as a site engineer, open Stock and issue material from your site store to your project. As **Park Vuthea**, receive new stock or transfer it from the main store to a site store. When confirming a PO delivery, you can add the goods straight into stock.
- **Dashboard (as Phan Vibol):** tap the map pins, move along the line chart, and tap the donut slices and stock categories.
- **Notifications:** every save tells the people it concerns (approvers, the requester, the PM, Procurement, Finance, the site team, and so on). Tap the bell to see them, open the item, or read **All activity**. In **Settings** inside the bell, each person chooses: only things for me, everything on my projects, or everything in the company. To watch it live, open the demo in two browser tabs as two different people (for example Chomreon Vathanak and Kum Sophea) and send a request from one.
- The look is the GID green glass style with the company logo; staff photos come from the 2026 org chart (folder `img/staff`, files `s01.jpg` to `s40.jpg`; replace a file to change a photo).
- Red badges show unread notifications on the bell, on each menu item, on the phone tab bar and on the browser tab. New notifications do not pop up; they wait in the bell list.
- On a phone, open the site in Safari or Chrome and choose **Add to Home Screen**. It then opens like an app with the GID icon. On Android and computers the app icon also shows the unread number.
- **Settings → Permissions:** as **Phan Vibol** (MD) or **Hang Sokpanha** (system admin), change what each group can do in each module, then save. Changes apply straight away and are logged. Kry Menglong (backup admin) can see the settings but not change them.
- **System Admin** (as Hang Sokpanha or Kry Menglong) can reset the demo data and download everything.

## Notifications in the live system

Notifications appear in the bell (with red badges on the menu, the phone tab bar and the browser tab) and, once Step 5 is done, in each person's Telegram even when the app is closed. Telegram messages follow each person's choice in bell → Settings (only mine / my projects / everything).

## PDF photo reports

The PDF is made in the browser. It needs an internet connection to load the PDF tool and the Khmer font the first time. Inside the Claude preview the download may be blocked; on your Netlify site it downloads normally. The Khmer labels on the report were translated for this demo, so please have them checked by a Khmer reader before using it with clients.

## Free plan limits to know about

- **Supabase Free pauses a project after about a week with no use.** Open the Supabase dashboard and click **Restore** to wake it up. The data is kept.
- **Netlify Free gives 300 credits a month.** Each deploy uses some of them, so drag a new version when you have a batch of changes rather than after every small edit.
- **Photos and PDFs:** in the browser-only demo they are kept inside the browser, which holds only about 5 MB, so keep to a few photos and PDFs of 1.5 MB or less. With Supabase they go to Supabase Storage (1 GB on the free plan) and PDFs up to 20 MB work. `schema.sql` creates the storage bucket for you.

## Before going live (Phase 1)

The demo is built for testing, not for real company data. The live version will:
1. Give each person their own login (email and password) instead of the "Acting as" switch.
2. Replace the open demo access rules in Supabase with strict rules for each role, so site staff only see their projects and only Finance and management see payments.
3. Store photos and drawings in Supabase Storage instead of inside the records.
4. Move to Supabase Pro ($25/month) for daily backups and so the project does not pause.

## Updating an existing database (version 12)

If your Supabase database was set up before version 12, do NOT run schema.sql again (it starts the database from empty).
Instead open Supabase → SQL Editor → New query, paste everything from `supabase/update-v12.sql`, and press Run.
It adds the location, late-report and safety-form columns and keeps all data and Telegram links.
Then open the demo, press **Reset demo** (keep Telegram links ticked) to load the new sample data.

## Updating an existing database (version 13)

Paste `supabase/update-v13.sql` into Supabase → SQL Editor and press Run. It adds the QA/QC photo, correction and PDF columns and keeps all data.
(On the GID demo database this has already been done.)

## Updating an existing database (version 14)

Paste `supabase/update-v14.sql` into Supabase → SQL Editor and press Run (adds project scopes). Already done on the GID demo database.

## Updating an existing database (version 15)

Paste `supabase/update-v15.sql` into Supabase → SQL Editor and press Run (staff details and the Telegram welcome message). Already done on the GID demo database.

## Updating an existing database (version 16)

Paste `supabase/update-v16.sql` into Supabase → SQL Editor and press Run. It adds the Site Visit Reports table and keeps all data.
Until it is run, the Site visits page opens empty and new site visits cannot be saved; everything else works.

## Updating an existing database (version 17)

Paste `supabase/update-v17.sql` into Supabase → SQL Editor and press Run. It adds the tables for Variations, Subcontractors (contracts and payment claims), Tests, Handover items and Warranties, plus two project columns (handover date and defect liability months). All existing data is kept.
The GID database (`bsqbdfpgsrsostronjyv`) already has this update. Until it is run on another database, those three pages open empty; everything else works.

What is new in version 17:
- Menu in groups (My work, Projects, Money & materials, Company).
- Each project opens as its own page with tabs: Overview, Daily reports, Drawings, Requests, QA/QC, Safety, Variations, Subcontractors, Cost, Handover, Team. People only see the tabs their role allows.
- Variations: Raised → QS prices → PM checks → MD approves the price → sent to client → client signed copy → added to an IPC claim.
- Subcontractors: list with insurance and rating, contracts (retention 0%, 5% or 10%), payment claims QS → PM → Finance invoice → paid, retention release.
- Handover: test sheets (insulation, earth, RCD, pressure, CCTV, data); a failed line raises a defect automatically. Handover checklist and warranties with end-date alerts.
- Site reports work without internet: they are saved on the phone and sent when the connection comes back.

## Updating an existing database (version 18)

Paste `supabase/update-v18.sql` into Supabase → SQL Editor and press Run. It adds the `device_sessions` table and the `device_beat` function. All data is kept.
The GID database already has this update.

What is new in version 18: Settings → Devices shows every phone or computer that unlocked the app, who is using it, when it was last active and whether it is online now. The System Admin (and backup admin) can sign one device, or all other devices, out; that device locks within a minute and asks for the passkey again. The MD can see the list but not sign devices out. The lock button in the menu now also marks the device as signed out.
Note: this is a demo control. Until real logins are added, it signs the app out on that device but does not stop a technical person from reading the database with the public key.

## Version 125
- New look for Chat (design 1 "Fresh", chosen by Jack), on phone and computer, light and dark, English and Khmer.
- The chat list: people on top (online first, a tap opens a private chat), larger buttons, and the project name instead of the code. The code is in Chat info.
- The + button beside the message box: Camera, Photos, File, Request, Site report, Task. Each person can send only the records they may open.
- Hold a message (right click on a computer): reactions, Copy text, Make a task from this (for people who may give tasks), See who reacted, and Edit / Delete for your own messages.
- Chat info: a switch for the alerts of that chat, its photos and files, and who is online.
- No database change. No Reset demo needed.

## Version 124
- People who work only in Site or Design no longer see contract values, budgets, unit rates and amounts. They see "Hidden", and the database leaves the prices out of the data sent to their phone. They still see what they typed themselves: petty cash, payment requests and their own site visits.
- The MD, System Admin, backup admin, PM, QS, Finance, HR, Admin, Procurement and Engineering see prices as before.
- The switch: Settings → Permissions → Prices (MD and System Admin only). Phones follow the next time they load the data.
- When site staff send a material request, the database works out the amount from the stock list and adds the MD step from USD 500.
- Do these **in this order**: (1) put the v124 app online; (2) wait until phones show the new version, because older versions cannot load after step 3; (3) run `supabase/update-v124.sql`. Its answer must show 9 save triggers, 1 alert trigger, 2 reading rules and the switch on.
- Then check: a site engineer opens a request and a project and sees no price; QS and Finance see all prices; a site engineer sends a material request.
- To go back: use the switch, or run `supabase/undo-v124.sql` to take the whole update away. No data is changed either way.
- No Reset demo needed.

## Version 123
- The database now checks the same rules as the app for staff details and settings. HR, the MD and the System Admin change staff details, departments and special roles. Everyone else can only change their own phone number and Telegram.
- New for HR: the "Special roles" box in Add staff and Edit staff. Only the MD and the System Admin can give or remove the MD, SYSADMIN and BACKUPADMIN roles.
- Settings: permissions by the MD and the System Admin, "PMs see" also by QS, display and alert choices by each person for themselves.
- Do these in any order: put the v123 app online, and run `supabase/update-v123.sql`. Its answer must show two rows, `staff_guard` and `app_settings_guard`, both with "O" (on).
- Then check: change your own display theme, edit a staff member as HR or MD, and change your own phone number as a normal staff member.
- To go back: run `supabase/undo-v123.sql`. No data is changed either way.
- No Reset demo needed.

## Version 122
- Photos and PDFs kept in Supabase storage are now private: only signed-in staff can open or upload them, the same as files on Google Drive.
- Staff see no difference. A link copied out of the app stops working after 30 minutes.
- Do these **in this order**: (1) put the v122 app online; (2) deploy the Edge Function `supabase/functions/gid-files` (JWT check off, as before), so photos still reach Telegram; (3) wait until phones show the new version, then run `supabase/update-v122.sql`. Its answer must show `public_bucket = false` and only two rules, both named "staff files".
- Then check: open an old site photo, send a new one, send a report to Telegram, on a computer and in the Android app.
- To go back: run `supabase/undo-v122.sql`. The new app works with both the old and the new rules. No file is moved or deleted either way.
- No Reset demo needed.

## Version 121
- New sign-in screen (chosen by Jack): slogan on one side, sign-in card on the other, moving green water behind. Night is the normal look; the button beside EN / Khmer gives Auto, Day or Night (kept on that phone or computer, only for the sign-in screen).
- One question at a time: phone number, then password. Create account asks five short questions.
- EN / Khmer: slide the knob to change the language.
- Accounts, passwords and sign-in rules are the same. People already signed in stay signed in. No database change. No Reset demo needed.

## Version 120
- S-curve actual line = exactly the overall % the team saved each week (ORCHID: 54, 69, 73, 81.8), no recalculation with newer weights. No database change. No Reset demo needed.

## Version 119
- Weekly client report fixed: it showed 0% for every trade when the week had no weekly progress row. It now uses the progress really saved up to that week, from the history (ORCHID week 51 = 73%, the week before 68.6%). Drafts saved with 0% correct themselves; reports already sent to the client are never changed.
- S-curve: weeks before weekly saving began use the same saved history instead of an estimate.
- No database change. No Reset demo needed.

## Version 118
- S-curve fixed: a weekly report saved with 0% (made for a week with no progress saved) no longer pulls the actual line down to 0%. Projects that started saving progress late (like ORCHID) now show a smooth line from the start (early weeks marked as estimates).
- A new weekly report for last week or this week uses the project's progress when that week has no saved progress (it showed 0% before).
- No database change. No Reset demo needed.

## Version 117
- **Bug fixed: new alerts missing from the bell for everyone.** The server sends at most 1000 rows per request, so GID loaded only 1000 of the 4000+ alerts (not the newest). GID now loads every table in pages of 1000, alerts and the activity log newest first.
- Pop-up notifications are **on for everyone** by default. In GID's own Android app (3.2) the phone asks "Allow notifications?" by itself after sign-in. In a browser that already allows them, GID turns them on by itself; otherwise the "Get pop-up alerts" card comes back every 3 days until they are on. (Anyone can still turn them off in My account.)
- The number on the GID app icon is right: the test pop-up carries the real number, and reading alerts or chat anywhere (computer, another phone) updates the icon quietly.
- Bell list: counts ALL unread alerts (it counted only the 80 shown) and **Mark all as read** clears all of them in one go. The Settings tab shows the real pop-up switch.
- Turning on can no longer hang: GID waits at most 45 s for the phone's answer, shows "Turning on…", and logs each try so the team can see why a phone failed.
- Android app 3.2 (install over the old app). Database: `supabase/update-v117.sql`. Edge Function `gid-push` updated (route /badge).
- No Reset demo needed.

## Version 116
- GID's own Android app **3.0** (no Chrome): GID runs inside the app; pop-ups come straight from Google's alert service (Firebase), shown by the app as a banner with sound and the number on the GID icon. Camera, gallery, location, microphone and file downloads work inside the app. Install it over the old app (no uninstall).
- Firebase project "GID Management" (gid-management-6233e); the secret key is only in Supabase → Edge Functions → Secrets (FCM_SERVICE_ACCOUNT).
- Database: `supabase/update-v116.sql` (done). Edge Function `gid-push` updated (Firebase sender).
- No Reset demo needed.

## Version 115
- Fix: the GID chime no longer plays when GID opens or comes back to the screen (what arrived meanwhile was already announced by the pop-up). It still plays for new alerts while GID is open.
- Android app 2.6: the GID home-screen icon shows the number of waiting GID pop-ups on Huawei / Honor phones; opening GID clears it.
- No database change. No Reset demo needed.

## Version 114
- New in My account, under "Pop-up notifications on this device": the button **Send me a test pop-up**. About 10 seconds after the tap, a pop-up "GID test ✓" arrives with the phone's notification sound on every phone or computer where you turned pop-ups on. Close GID after tapping to test it the way staff get alerts; if GID stays open, the Kalimba chime plays too. It is not saved as an alert and not sent to Telegram. Once a minute per person.
- Database: run `supabase/update-v114.sql` (done). Edge Function `gid-push` updated (route /test).
- No Reset demo needed.

## Version 113

- Pop-up notifications: after "Turn on" the question card always closes. If the phone or browser did not allow notifications, GID now shows how to allow them (English and Khmer) instead of doing nothing.
- New Android app 2.2 (GID-Management.apk): shows Android's own "Allow notifications?" question. Installs over the old 2.1 app (same GID key), no uninstall needed.
- No database change. No Reset demo needed.

## Version 112

- Pop-up notifications even when GID is closed (computer Chrome / Edge / Safari, Android, iPhone with GID added to the Home Screen), with the phone's or computer's normal notification sound, and the number on the app icon. Each person turns it on once: the dashboard asks "Get pop-up alerts on this device?", or the profile menu switch "Pop-up notifications on this device".
- Signing out stops pop-ups on that device (also when the System Admin signs a device out or an account is disabled). At most 30 pop-ups to one person in 10 minutes. Telegram alerts keep working as before.
- Tell staff: keep a screen lock on your phone (pop-ups show the alert text on the lock screen); don't turn pop-ups on for shared office computers.
- Database: update-v112.sql (already run) + new server helper gid-push. No Reset demo needed.

## Version 111

- Notification badge while GID is open: the browser tab shows "(N)" and a red number on the GID icon; an installed GID app (computer taskbar / Dock, phone home screen) shows the number on its icon. N = your unread alerts + unread chat messages.
- Sound for new alerts and chat messages while GID is open (Kalimba sound, chosen by Jack). Each person can turn it off in their profile menu: "Sound for new alerts". The sound starts working after the first tap on the page (browsers require this).
- No database change. No Reset demo needed.

## Version 110

- Dashboard money panel: cards in this order: Client owe us → Total spent → Total paid → We owe → Net balance.
- "Client owe us" now counts everything billed to clients (paid and not paid), with "received" and "not received" underneath, so a claim marked Paid by Finance stays visible. Net balance = Client owe us − Total spent.
- Total spent now also counts app bills Finance already marked paid (before, they dropped out), so the number goes up.
- New chart: billed, received and spent for the last 6 months, plus a net balance line; tap a bar to see the invoices or bills.
- New claim: the Milestone box is gone; the name is made automatically (e.g. "Milestone 2 · 30%").
- No database change. No Reset demo needed.

## Version 109

- GID Chat is faster: your own messages, stickers and reactions show the moment you tap (a small clock until the server confirms; Retry / Remove if sending fails); new messages from others arrive faster (checks every 2 s while the chat is busy); only new messages are drawn, so photos and voice messages no longer reload and the chat no longer jumps.
- "Due date" is now "Deadline" everywhere (tasks, documents, invoices, handover, calendar, dashboard, alerts), English and Khmer.
- No database change. No Reset demo needed.

## Version 108

- GID Chat: new sticker set "Team" (opens first in the Stickers tab): 8 stickers made from three GID staff 3D avatars: OK boss, Thank you, On my way, Done, Good morning, Let me check, Lunch time, Great job. Labels in Khmer in Khmer mode; Telegram copies say "Sticker: <name>".
- Database: update-v108.sql (already run). No Reset demo needed.

## Version 107

- GID Chat: emoji button next to the message box (the full emoji set, search, recent ones), reactions (hold a message: 👍 ✅ 🙏 😊 💪 ⚠️ or any emoji; tap a reaction to add or remove yours, hold it to see who reacted), and stickers: Builder (Bong Kong), Dee (the GID diamond) and Stamps (English + Khmer), 8 each. Sticker labels show in Khmer in Khmer mode. Telegram copies say "Sticker: <name>".
- Stamps are only pictures: they do not approve anything in the system.
- Database: update-v107.sql (already run). No Reset demo needed.

## Version 106

- GID Chat voice messages are faster: a short voice message (up to about 80 seconds) is sent straight inside the message, with no file upload; the microphone stays ready for 30 seconds so the next voice message starts at once; sound is recorded smaller (still clear for speech).
- Android app 1.1 (new APK): the microphone now works for voice messages. Uninstall the old app first, then install the new APK.
- No database change. No Reset demo needed.

## Version 105

- **GID Chat** (Chat in the bottom bar on the phone; alerts moved to the bell at the top): one group chat per project (made automatically for the project team), private 1-to-1 chats, your own groups. Text, @mentions, photos, files, voice messages, and "Send to chat" on requests, site reports, tasks and documents. No voice or video calls.
- Telegram copy only when the person is not online in GID (at most one per chat every 5 minutes; an @mention always gets through).
- Delete really removes the text and files from the chat (a locked copy is kept for company history). A Telegram copy already sent cannot be taken back.
- Tell staff: Chat is a company tool. Do not send passwords, salary or bank details in it.
- Database: update-v103.sql (already run). No Reset demo needed.

## Version 104

- S-curve: when weekly progress saving starts in the middle of a project (only one or a few saved weeks), the green actual line now starts at 0% and follows the plan's S shape up to the first saved week, solid and curved, instead of a single dot. Early weeks are marked as an estimate when tapped. Nothing else changed; no Reset demo needed.

## Version 102
- Decided by Jack: the GID Payables Google Sheet has ONE TAB PER PROJECT (tab name = project code). GID reads every tab; a bill counts for the project of its tab. Finance / MD / System Admin press "Make one tab per project" once on Dashboard → Money (a backup copy is made first; rows 22–25 coded GID-ORCHID-002..005 go to GID-ORCHID-001). New projects get an empty tab added when Google allows it, else Finance presses "Add missing project tabs".
- Money opens on All projects; a sheet row with an unknown project code counts only under All projects. PMs receive only their own projects' payables.
- Database: update-v102.sql (lock key). File helper gid-files redeployed (index.ts, report_text.js, payables_xlsx.js).

## Version 100
- Bug (Jack): a site report now counts for the person, whatever project it was sent from (another project or a typed "Other project"). Meas Oukdom's End of day from GPP villa now shows ticked; reminders no longer list people who reported from another site. Database: update-v100.sql (reminder check).
- Asked by Jack: Dashboard → Money has two new cards, Total spent (payables sheet column F) and Total paid (column G), for the project picked or all projects.

## Version 99
- Asked by Jack: Khmer text uses the Krasar font (Regular; bold is made by the phone) on all screens and in Khmer PDFs. PowerPoint files keep Noto Sans Khmer for clients' computers.

## Version 98
- Asked by Jack: leave request alerts (and Telegram) now carry the full leave card: name, project, from/to, days, reason, who it waits for and who comes next.
- Help videos 18-21 (English voice, Khmer subtitles): Update progress (site), Progress for PM and QS, Schedule, Designers: tasks then daily report.

## Version 97
- Asked by Jack: the S-curve actual line is a solid, smooth curve (no dots, no straight pieces). Weeks with no saved progress follow the plan's S shape, scaled to today's real %.

## Version 96
- Bug (Jack): a project with no weekly progress saved yet showed only one dot on the S-curve. Now a dotted "estimate" line runs from 0% at the start to today's progress; real weekly saves draw the solid green line from then on.

## Version 95
- Asked by Jack: offline mode. GID opens with no internet (after it was opened online once on that phone) and shows the last data with a bar "Offline · showing data from …".
  - Site reports, progress, requests, tasks and approvals made offline wait on the phone ("Waiting to send · N") and are sent by themselves when the internet is back.
  - An offline approval is not sent if someone else decided the step first; the person gets a message.
  - Orders, stock and payments (Procurement, Store, PO, Mark paid) need internet.
  - Signing out deletes the phone's copy of the data and asks before deleting changes not yet sent. A copy older than 7 days does not open offline.
  - Tell staff: keep a screen lock on the phone, and sign out on a shared phone.

## Version 94
- Asked by Jack: progress made simple. One "Progress" button per project replaces Update progress, Progress this week and Plan & weights.
  - Each trade: tap - or + (5% steps) or type the % done, then Save. The top shows Done and Should be.
  - Weights (QS) at the bottom of the same window: tick trades, weights must add up to 100, "Use BOQ" fills them from the BOQ. A change keeps the old plan line. Existing weights are kept until the QS changes them.
  - The planned line follows the project start and finish dates. Cost & planning (money) never changes progress.
  - The weekly report now only shows progress (button "Update in Progress").
- Phone fixes: project page buttons, Daily Reports cards, bigger "i" and Remind buttons, pages start below the iPhone notch, shorter dashboard header.

## Version 93
- Asked and approved by Jack: S-curve done properly.
  - Plan & weights (project page, QS / MD / PM): each trade's weight is drafted from the BOQ and the project amount; the QS checks it, the PM sets planned start and finish per trade. Save plan = a new plan version; the old plan line stays on the chart. No approval step.
  - Progress this week (site engineers, phone): tick fixed steps per trade. The week closes Sunday 23:59. Every day counts except Khmer New Year and Pchum Ben.
  - Progress can't go lower than last week. Only the PM, QS or MD can correct it, with a reason that is kept in the history. The database keeps the history and saved plans safe.
  - S-curve on the project page: planned vs actual, gaps for weeks with no progress, holiday bands, tap a week for details. The same planned % is used on the dashboard and the weekly report. One decimal everywhere.
  - Database: update-v93.sql (plan_versions, progress_snapshots). System Admin: press Reset demo once for the new demo numbers.

## Version 92
- Asked by Jack: a new Dashboard (only the inside of the Dashboard page changed; menu and top bar the same).
  - LIVE badge, the same 4 number boxes, and a new green "Needs your attention" bar: approvals waiting over 2 days, daily reports not sent, drawings with the client over 7 days, projects behind plan, bills due in 7 days, stock below minimum, reports away from site. Tap a chip to see the items, tap an item to open it.
  - Map row: the projects map and list, Requests (Waiting / Recent) and Daily reports today (rings, names, Remind).
  - "More details" tabs: Sites today, This week, Projects, Site visits, Design team (new), Money, S-curve (tap a project to open its curve), Stock, MD checks. Nothing from the old dashboard was removed.
  - Every card and line opens its page or item. People only see and open what they could before.
  - Dark mode has its own dark green look. Khmer for all new words.
- No need to press Reset demo.

## Version 91
- Asked by Jack: easier screens and animation.
  - My work says Good morning / Good afternoon / Good evening (Khmer name in Khmer).
  - Site staff: a "Today's reports" card shows Morning / End of day / Overtime in colour (green sent, red due or late, grey not open yet) with one big button for the next report. The yellow warning is gone.
  - Phone: long page explanations are behind a small ⓘ button.
  - Animations everywhere: pages slide, buttons ripple, windows slide up on phone, lists and numbers appear smoothly, a green tick after Send / Approve, tabs slide, the bell swings on a new alert, photo upload rings, menu groups fold, smooth light/dark switch. Off when the phone is set to reduce motion.
  - Phone: swipe a request right to approve (PM, QS, MD, line manager steps only; always asks first), left to open it. Pull down to refresh.
- Decided by Jack: an End of day site report can be sent only from 16:00 (before that it is grey "from 16:00"). The database checks it too (update-v91.sql).
- Fixes: "Check stock and order" cannot run twice on a double tap; saving an edited announcement no longer jumps back to the Dashboard; a request that changed while its window was open is refused ("Open it to check"); a few Khmer words corrected.
- No need to press Reset demo.

## Version 90
- Fix sweep (asked by Jack): places where Save ignored what was picked or typed.
  - New tasks → Pick from list: a ticked task becomes a row at once ("Add ticked tasks" is now "Done").
  - Site assessment: a typed new scope is added when you move on; a typed new item asks "Add … as a new item?" (that box is also the search box).
  - Material request: Needed by and Note stay as typed when items or photos change.
  - Update progress: the Status choice stays when scopes are ticked.
  - My daily work: typing floor / revision / discipline counts as working on that row; a second Send after an error does not make own tasks twice.
  - An outside tap or the phone Back button no longer closes: material request, weekly report editor, transmittal letter, check stock and order, planned dates.
  - Save waits while photos are still being read (forms, site report, design report, site visit, test sheet); a second tap cannot save twice.
  - Manage team: only the MD / System Admin can change the Project Manager (same rule as Project settings).
- No database change. No need to press Reset demo.

## Version 89
- Fix (Jack): Update progress → Scopes in this project. Ticking a scope now adds it to the table at once (marked New, 0% share); unticking takes it out. Before, ticks only counted after a small "Apply scopes" button, and Save progress ignored them, so new scopes were never saved. Shares must still add up to 100% (or tap Use usual shares). Only the PM, QS, MD and System Admin change scopes and shares; site engineers enter progress only.
- No database change. No need to press Reset demo.

## Version 88
- Announcements can be edited (asked by Jack): Edit next to Withdraw (list and window), for the people who can send announcements. Title, message, importance and "show until" can be changed. Everyone sees the new text at once; no new alert and no Telegram message. The window shows when and by whom it was edited. A withdrawn announcement cannot be edited.
- Database: supabase/update-v88.sql (already run). No need to press Reset demo.

## Version 87
- Site assessments, information first and photos after (asked by Jack): 6 steps now. Step 4 Items = status, %, condition, action, remarks only. New step 5 Photos = every item filled in step 4, each with Camera and Gallery. Sign-off is step 6.
- Delete forever (decided by Jack): the MD and the System Admin can delete a site assessment for good, only from "Removed assessments" (Remove it first), with a reason and the number typed. Its photos are deleted too (Google Drive photos go to the Drive trash, emptied by Google after 30 days). One line stays in the activity log. Everyone else can still only Remove and Restore.
- Database: supabase/update-v87.sql (already run). The gid-files helper was updated (deletes only the assessment's own photos). No need to press Reset demo.

## Version 86
- Fix (Jack on site, broken photos): photos still waiting to upload are now kept safely on the phone (its own photo storage, no size limit) until each one is saved. If the page reloads, a new version loads or the window closes, the waiting photos come back the next time the assessment is opened and are sent by themselves ("N photo(s) not sent yet were found on this phone: sending them now").
- Empty photo places (shown as broken pictures) are never saved or shown again. The 15 empty places on SA-2026-0002 were removed from the database.
- A photo you delete is also deleted from the phone's waiting list. Waiting photos older than 30 days are cleared.
- No database change. No need to press Reset demo.

## Version 85
- Fix (Jack on site, photos still 3): a draft kept on the phone could bring back an old copy of an assessment with fewer photos. Now photos already saved are always kept when a draft is reopened.
- New: when a new version comes out while a window is open, a dark bar at the top says "New version ready" with **Update now**. It saves your work first, then updates. (Before, the phone kept the old version until every window was closed, so the v84 fix did not reach phones that were in the middle of an assessment.) The app now checks for a new version every 3 minutes.
- No database change. No need to press Reset demo.

## Version 84
- Fix (urgent, found by Jack on site): site assessment photos. When many photos were added to one item, only the first ones (3) were kept, because photos added while an upload was still running were lost. Now every photo is kept, uploads go one by one with "Uploading photos… N left" at the top, and Save draft / Finish / closing the window wait until all photos are saved.
- Safety: an older editor window can no longer overwrite newer work on the same assessment.
- Photos lost before this fix were never uploaded: add them again from the phone gallery. No database change. No need to press Reset demo.

## Version 83
- Site assessments, step by step: ① Information › ② Scopes › ③ Floors › ④ Items › ⑤ Sign-off, with big Back / Save draft / Next buttons; tap a step number to jump.
  - Information: Type of project (House / Commercial / Residential); House type and House / plot no. show only for House.
  - Scopes and floors: Preset (the GID checklist), Preset + custom (add, rename, remove, move scopes and floors), or Custom (start blank, type items or search the preset list).
  - Saved by itself: after step 1 the assessment is saved as a Draft (everyone sees it); every change is saved half a second later, photos uploaded at once, "Saved ✓ time" at the top. No signal: kept on the phone and sent later. Finish marks it Completed.
  - Bigger text boxes, a wider "Add an item" box, small animations (slide between steps, ripple on tap).
- Assessment page: 3 buttons only: Continue filling in, Download (PDF report → English / Khmer, Excel, Slides → Presentation / PowerPoint), More (Mark checked, Remove).
- Remove needs a reason and the assessment number typed. Removed assessments stay in "Removed assessments" at the bottom; the MD, System Admin or the author can Restore.
- Database: supabase/update-v83.sql (already run). No need to press Reset demo.

## Version 82
- New: **Site visits → Site assessments** (the GID site assessment checklist, one house = one assessment).
  - Download the blank checklist (PDF / Excel) to print.
  - New assessment: project name, house / plot no., house type, date, weather, surveyed by, GPS pin; 131 items in Structure, Architecture, MEP, ELV, Landscape; tap an item for status, % done, condition, action, remarks and any number of photos; own items can be added.
  - Joint survey sign-off: summary filled from the checklist, GID and client sign with a finger.
  - Downloads: PDF (English / Khmer), Excel (the checklist file filled in), presentation (PDF / PowerPoint). QS or the MD press Mark checked.
  - A site visit has a "Site assessment" button that starts one with the client filled in.
- Database: supabase/update-v82.sql (already run). No need to press Reset demo.

## Version 81
- 🔔 Remind button shows only when it is useful: site Morning from 08:30, End of day from 16:45, design daily work from 17:30 (Saturday 11:30). It stays after the deadline until the report is sent, then disappears; it comes back for the next report of the day.
- No database change. No need to press Reset demo.

## Version 80
- Daily report reminders on Telegram (Monday to Saturday; not on Sundays, holidays or approved leave):
  - Site: Morning reminder 08:30 to whoever has not sent, 09:15 list of who is missing to the project PM, every QS and the MD. End of day: 16:45 and 17:30.
  - Design: 17:30 reminder, 18:15 list to the Head of Design, every QS and the MD (Saturday 11:30 and 12:15).
- **🔔 Remind** button on each red name in Site reports today / Designers' daily work today (MD, System Admin, QS, the project's PM, Head of Design). A reminder sent by QS goes out in the MD's name.
- Only staff who linked Telegram get the Telegram message; everyone sees it in the app alerts.
- Database: supabase/update-v80.sql (already run). No need to press Reset demo.

## Version 79
- New weekly report: the day box starts on today. Everyone (also people with one project) now sees the project + day window first, then Start.
- No database change. No need to press Reset demo.

## Version 78
- Weekly report fixed: **New weekly report** → choose project and week → **Start** now opens the report (before, the window closed and nothing happened when you see more than one project).
- No database change. No need to press Reset demo.

## Version 77
- PDF download fixed (Brave / Chrome app windows). The PDF downloads by itself only right after your tap; otherwise press **Download PDF** (works every time). New **Open in new tab** button opens the PDF in the browser's viewer to save it there. No hidden second download any more.
- Tell staff: if a PDF still does not download, click the blocked-download icon in the browser's address/title bar and choose **Always allow** for this site (once).
- No database change. No need to press Reset demo.

## Version 76
- **Real PDF documents (asked by Jack):** every report PDF (site reports, site visits, defects, inspections, safety, VO, test sheets, transmittals, weekly report) is now a real document: sharp text at any zoom, text you can select, copy and search, Khmer written with the app's own fonts, photos kept as photos, files about 4–8 times smaller. If it ever fails, the old picture PDF is made instead.
- **Site visit PDF for the client (asked by Jack):** PDF English / PDF ខ្មែរ first asks "Who is this PDF for?". For the team = the full report as before. For the client = choose what the client may see (same ticks as the client presentation; internal items start unticked; any photos), then Make PDF. The client PDF is titled "Site Visit Summary · Prepared for (client)", leaves out what is not ticked, numbers the sections again and has only two sign-off boxes. The choice is remembered for that report.

## Version 19 (testing fixes)

No database change. Fixes from the automated test round (about 4,700 checks by four AI test helpers):
- Drawings: a duplicate drawing number is refused; an older revision can no longer be issued over a newer one; only one new revision at a time; PDF and progress are locked while a drawing is in review.
- Defects: "Who fixes it" follows the chosen project's team; failed test lines are assigned to the project's site team (not the tester); a test line needs its circuit name.
- Money: a PO cannot be more than the approved request; the QS cannot certify more than the subcontractor claimed; retention can be released more than once without losing later retention; the dashboard "Spent this month" now includes bills paid in the app.
- Variations: a priced line without an item name is refused instead of silently dropped.
- Site reports: "Copy last report" copies the plan only from the same kind of report; designers' daily hours (0–16) and progress are checked.
- Site visits: the GPS pin is required; only the author, the visitors or an approver can change the status.
- Overtime and leave go to the right line manager (site staff → project PM, office teams → their head).
- Tasks can be edited and reopened; suppliers can be edited; history shows the time; dates no longer slip a day between midnight and 7 AM.
- Phone: the subcontractor contracts table scrolls sideways; more Khmer text.

## Version 20: sign in and sign up

Database: `supabase/update-v20.sql` (already installed on the GID database and tested: 41 of 41 checks).

- The start screen has three tabs: **Sign in** (phone number or email + password), **Create account**, and **Demo passkey** (works as before, including "switch person").
- A new account cannot be used until **HR, the System Admin, the backup admin or the MD** approves it in **People → Accounts** and links it to the right staff profile. They get a bell and Telegram alert for each sign-up.
- Signed in with an account, you are always yourself (no switching). Tap your name for **My account**: change password, sign out.
- 5 wrong passwords lock the account for 15 minutes. Forgotten password: an approver presses **Reset password** and gives the temporary password in person; the person must change it at the next sign-in.
- Passwords are stored only in scrambled form, in a part of the database the public website key cannot read.
- Still a demo: the other tables are open to the public key until the next step (per-role database security). Use sample data only.

## Version 27: forgot password, administrator sign-in, removing old accounts, archiving projects

Database change: run `supabase/update-v27.sql` once (safe to run again).
- **Forgot password** on the sign-in screen: the person types their phone or email. The System Admin gets a temporary password by email (once set up) and Telegram, checks it is really that person, and gives it in person. Their old password keeps working until they use the temporary one (24 hours), and they must choose a new password at first sign-in. At most 3 requests an hour per account.
- **Administrator sign-in**: its own screen at `admin.html` (also "System Admin sign-in" under the staff sign-in). Only System Admin and backup admin accounts get in; every administrator sign-in is recorded in the activity log, and the app shows an ADMINISTRATOR label.
- **People → Accounts → Disabled / rejected**: the System Admin can Remove an account. It leaves the list and its phone/email is freed; it is kept in the database history.
- **Projects**: a Completed project can be archived (Archive button; on phones, swipe the project to the left). Archived projects are hidden from all lists and can be restored from Projects → Archived. Nothing is deleted.

## Version 26: pilot with real data, demo kept separately

Database change: run `supabase/update-v26.sql` once, AFTER this version of the app is live.
- **Staff accounts** (Sign in with phone or email) open the **real company data** in the shared database. The database now opens only for staff who are signed in with their own account.
- **Demo passkey** opens a **demo with sample data on that phone or computer only**: nobody else sees it, no Telegram messages, and "Reset demo data" only resets that device's demo.
- The shared database was cleared of the demo projects and their records (a full copy is kept in the database schema `backup_v25`). Staff list, accounts, permissions, alert choices and public holidays were kept.
- "Reset demo" can never touch the real data.

## Version 25: simple account commands for the owner (Supabase only)

Database change: run `supabase/update-v25.sql` once. Adds eight plain-English account commands for the SQL Editor (list, find staff, kick out, block, unblock, approve, add, reset password). The app is unchanged. Guide: docs/ACCOUNTS-ADMIN.md.

## Version 24: a phone number can sign up again after the person left

Database change: run `supabase/update-v24.sql` once (safe to run again).
- When HR removes a staff member, their sign-in account is switched off at once and they are signed out.
- If someone signs up again with the phone number or email of a removed person, or of a rejected or switched-off account, the sign-up now goes through to HR for approval. The old account keeps the old number as history (shown as "released" in People → Accounts).
- A number that is in use by a current staff member, or waiting for approval, is still refused.

## Version 23: announcements, sign in every day, clear alerts, approved rules, staff ID number

Database change: run `supabase/update-v23.sql` once (safe to run again).
- **Announcements** (Settings): the System Admin, backup admin, MD and HR can send a message to everyone, to departments or to chosen people. It arrives in the app and on Telegram; Important ones stay as a banner on Dashboard / My work until "Got it". The sender sees how many have read it and can withdraw it.
- **Sign in every day**: every sign-in (staff account or demo passkey) ends at 03:00 Phnom Penh time; staff sign in again for the new day. Unsent site reports are kept and sent after signing in.
- **Clear alerts**: every app and Telegram alert now has the same layout — kind (action needed, approved, rejected, reminder, announcement, for your information, welcome), what happened with its number, project number and name, amount, date, the same in Khmer, who and when. Drawing uploads and progress changes are bell only (no Telegram). New: possible split PO alerts the MD; "your account is ready" for new staff. Full list: docs/NOTIFICATIONS.md.
- **Approved rules**: only the project's PM does "PM checked" on a VO; only Finance marks payments paid; PMs act only on their own projects (MD on all); nobody approves their own drawing; only the QA/QC inspector, the project PM or the MD passes/fails/closes QA/QC items.
- **Staff ID number** on the badge (GID-001…), editable by HR / MD / System Admin in People or with the pencil on the badge.
- iPhone: buttons inside windows that jump to another screen now work like the menu fix.

## Version 22: Schedule & Meetings, staff badges, Settings freeze fix

Database change: run `supabase/update-v22.sql` once (adds the `events` and `holidays` tables; safe to run again).
- New **Schedule** (menu: My work → Schedule): month calendar and Today / Tomorrow / This week list, meetings, inspections, site visits, progress claims, deadlines. Cambodia public holidays 2026 and 2027 shown in red (HR and System Admin can add or change them; 2027 Visak Bochea and Royal Ploughing dates still to confirm). Dates from the other modules (tasks, IPC, VO, QA/QC, site visits, deliveries, drawings, leave, handover…) appear automatically and open the original record. Meeting attendee picker grouped by department with search; invited people get an alert and Telegram message. "Add to schedule" on projects, IPC, VO and inspections. Approved leave is shown to everyone (no reason); pending leave only to the people involved.
- **People**: tapping a person now shows two hanging staff badges (front and back) in GID green, with all their details; Back button, phone Back or Escape removes them. On phones swipe to see the back.
- **Settings freeze fixed** on tablets and phones: the permissions table no longer traps scrolling, the page no longer redraws while your finger is on the screen, and "Telegram bot: Checking…" now finishes (or says it did not answer).
- Khmer test-sheet answers now read ត្រឹមត្រូវ / មិនត្រឹមត្រូវ.
- Fix (25 Nov): on iPhone, tapping a module in the menu now opens it (before, Safari jumped back to the old screen).

## Version 21: screen, PDF and Khmer fixes

No database change. Fixes from the full visual check (computer, 3 phone sizes, every PDF, Khmer review):
- Screens: dashboard legend, Settings permissions table (no overlap, keeps your place, no more redraw every minute), page no longer scrolls behind windows, long windows keep the title and Save button visible, photo viewer / Alerts / menu close correctly with Escape and the phone Back button, dark-mode badges readable, solid dark menu on phones, all phone buttons at least 40 px, readable step names instead of codes.
- PDFs: Khmer text no longer breaks apart in English PDFs, sign-off boxes fit, long reports continue on the next page instead of losing text, English removed from Khmer PDFs (test sheets, VO, site visits, org chart), one date format, org chart correct in dark mode, phones download the PDF with an "Open PDF" button.
- Khmer: about 480 corrections and additions with one standard word list (for example Variation = ការងារកែប្រែ (VO), Quotation = សម្រង់តម្លៃ, Pay = ទូទាត់, Retention = ប្រាក់កាត់ទុក, Passkey = កូដសម្ងាត់).

## Version 28
- **New tasks panel:** in Projects → Tasks, "New task" now lets you add several tasks at once. For each one you pick or type the task, choose who does it (only people on that project's team), the due date and the priority. "Pick from list" lets you tick many common tasks in one go. When you press **Save and assign**, every person gets an alert for their own task straight away (bell and Telegram).
- **Project org chart:** always laid out side by side (landscape), on computer and phone. On a phone the whole chart shrinks to fit the screen. Teams the project doesn't have (for example no QS) are left out, so the chart stays tidy.

## Version 75
- **More than 6 photos in site visit presentations (asked by Jack):** in **Presentation for client** you can now tick as many photos as you need.
  - Each photo slide holds up to 6 photos. More photos continue on the next slide, shared out evenly (7 photos = 4 + 3) and marked "1/3", "2/3"… in the title. Photo numbers keep counting (7, 8, 9…), so captions stay in order.
  - New **All** and **None** buttons for photos. The first 6 are still ticked at the start; your choice is remembered for the report as before.
  - **Presentation (internal)** now shows every photo too (it showed only the first 6).
  - PDF slides and PowerPoint both follow. The PowerPoint maker now fetches all the photos together, so it is quicker with many photos.

## Version 74
- **Drafts (asked by Jack):** what you type in a window is kept on this phone or computer until you save or send it.
  - A tap outside a window, or the phone Back button, no longer closes it once something is typed. Use **Cancel** or **×** to close.
  - Closing with Cancel or × keeps a draft. Open the same window again and your typing comes back ("Your draft is back · Start new").
  - Covered: Site visit report (with a Draft card on the Site visits page, photos included), Site daily report, My daily work (design), and every ordinary form (defects, variations, requests, claims…).
  - Not kept: passwords, file uploads in ordinary forms, and edit / account / permission windows (so one record's draft can never fill another).
  - Drafts stay on that device only, for that person, and are removed after saving or sending.

## Version 73
- **Site visit presentations (asked by Jack):** open a site visit report and there are two new buttons.
  - **Presentation (internal):** the full report for the team (9 slides: cover, visit at a glance, requirements, condition, constraints, risks and opportunities, photos, recommendation and actions, thank you). Tick, reorder or add your own slide.
  - **Presentation for client:** tick what the client may see. Budget, risks, opportunities, go / no-go decision, estimated value, lead source, actions and client contact start unticked. Pick up to 6 photos. The slides arrange themselves to fit what you tick. "Remember my choice" keeps the ticks for that report.
  - Both make **PDF slides** or an editable **PowerPoint**, in English or Khmer. The site pin shows as a satellite picture when there is internet.
  - Read the photo captions and scope notes before sending to a client.
- Security: photo links inside pictures are now made safe everywhere.

## Version 72
- **Exact amounts (asked by Jack):** money is no longer rounded anywhere: $9,749.50 shows as $9,749.50 (whole amounts stay $9,750). Chart labels show the exact amount.
- **BOQ budget from Excel:** Cost & Claims → Set BOQ budget → **Upload Excel**. The sections and amounts are filled from the file (summary sheet, or the sub-totals of a detailed BOQ); check and edit them, then Save budget. Typing by hand still works.

## Version 71
- **Documents · Edit details (asked by Jack):** open a document → **Edit details** to fix the number, title, type, discipline, due date or comments. Before approval: whoever works on it. Any time: the DC, MD or System Admin (the number is locked once it went to the client). A document now shows the transmittal it went in; tap it to open or edit the transmittal.
- **Tasks · Edit fixed:** editing a task on an "Other project" keeps the typed project name, so designers can fix a wrong project or task name without picking a company project.

## Version 70
- **Procurement (asked by Jack):** on a Material or Purchase request, Procurement presses **Check stock and order**: stock first for every item, the rest is ordered. No supplier or price to type: the PO uses the rates already approved. **Mark in progress** shows they are working on it.
- **Tracking:** every request shows In progress → Stock checked → Ordered (or Released from stock) → Delivered to site.
- **Received on site with photos:** the site taps **Received on site**, writes what arrived and adds photos. For ordered items this is the PO delivery (stock in, bill to Finance).
- **Photos on requests:** add photos when making a request (not leave).
- **Site reports today:** each person shows Morning / End of day / Overtime with ✓ or ✗ and the time, in colour (green on time, orange late, purple overtime, red missing, grey not due yet).
- **Overtime report from 18:30 only.**
- Database: new columns on requests and purchase orders (update-v70.sql), already run.

## Version 69
- **Transmittal letter (asked by Jack):** New transmittal → fill the form (To fills in with the project's client) and tick the drawings → **Next: check the letter**: the app drafts the letter (subject with the project name, text for the purpose). Change anything, set copies and remarks per drawing, then **Submit and make PDF**.
- **Edit / Delete after submit:** Transmittals tab → tap one → Make PDF, **Edit** (letter, add or take off drawings with no client answer yet) or **Delete** (with a reason, kept as a record). Drawings taken off go back to "Approved, ready for client". Only the DC, MD and System Admin.
- **Project page:** the "Drawings" tab is now **Documents** and shows only that project's documents and transmittals. The Documents module still shows all projects. "Drawing register" is now **Document register**.
- Database: new columns on transmittals (update-v69.sql), already run.

## Version 68
- **Documents: new approval step (asked by Jack):** the designer, Head of Design or DC checks the drawing first, uploads it and presses **Send for approval**. Then the **PM of that project, any QS or the MD** presses **Approve** (or Return with comments). The Head of Design no longer approves at this step. Nobody approves their own drawing (except the MD). The approvers get the alert and a "to do" item.
- **No progress % on documents:** the Progress bar and Update progress button are gone from the document window (designers still report progress in My daily work).
- **Transmittal fixes:** the transmittal PDF letter was failing; it now downloads, with a tidy info box. The drawing list in New transmittal is lined up.

## Version 67
- **Documents → New document (asked by Jack):** Type and Discipline can be typed: choose "Other (type your own)…" and write it (e.g. Shop drawing, Landscape design). A typed one is in the list next time. More standard choices added (Shop drawing, Material approval, Specification, BOQ, Report; Landscape, Civil).

## Version 66 (includes 65)
- **Project page → Daily reports → Design reports (asked by Jack):** only the designers of that project (team, open task on it, or reported on it) and only that project's work. The Daily report module still shows the whole design team.
- **Documents (asked by Jack):** designer → internal check (Head of Design) → the Document Controller presses **Upload for client** (site, PM, MD see it, "With client") → **Client answer** A Approved / B Approved with comments / C Revise & resubmit / D Rejected (date, comments, client mark-up, reason Client change / GID mistake) → **Upload revision** (number goes up by itself, old one superseded). Only the DC (and the MD / System Admin) sets the answer and uploads revisions.
- Register: filters, Rev, times revised (flag at 3+), days with the client; full history per drawing; old revisions open with a SUPERSEDED mark; site sees only the latest with "Approved for construction" or "Not approved yet".
- Reminder to the DC and PM after 7 days with the client; **Transmittals** (several drawings at once + PDF letter); **Download register (Excel)**; **Design quality** for the Head of Design, MD and DC.
- Database: supabase/update-v66.sql (documents client columns, transmittals).

## Version 64
- Fixed: a person added to a project team twice showed twice in "Site reports today" (and the team list). Now counted once, and the app never adds the same person twice.
- Designers' panel (asked by Jack): the Head of Design is included too (sent / not sent, open tasks, Available).

## Version 63
- **Client claims (asked by Jack):** Cost & Claims → **Client claims** → **New claim** with two payment terms: **Progress claim (IPC)** (period + amount) or **Milestone claim** (milestone name + % of the contract value; the app works out the amount and stops the total going over 100%).
- **QS sends straight to Finance** (no PM or MD step): Draft → Sent to Finance → Finance **Raise invoice** (client invoice, due in 30 days) → **Mark received**. Claims already at QS checked / PM verified / MD approved can be invoiced by Finance as they are.
- **Receivable and payable** on the dashboard: one project at a time (picker like the S-curve), or All projects.
- Database: supabase/update-v63.sql (claims.claim_type, milestone, pct).

## Version 62 (includes 61)
- **Role badge removed (asked by Jack):** the GID logo badge no longer shows for anyone (after names, on the staff ID card, on the phone photo at the top right, on the org chart).
- **Report streak only for site staff (asked by Jack):** designers and architects have no streak card and no medal.
- **Designers: open tasks and "Available" (asked by Jack, option C):** each designer card in Design reports shows open tasks (and overdue), or a blue **Available** label; a line "N designers available now" with **Give a task**. A designer with no task can tap **I'm available** or **Helping on…**.
- **Calendar (asked by Jack):** no tasks. It keeps events (Meeting, Site walk, Inspection, Client visit, Testing & commissioning, Handover, Training, Other), QA/QC inspections, drawing due dates, leave days, site visits and public holidays. The dashboard "This week" box shows the same.
- **Dashboard "Receivable and payable"** (replaces Spent vs billed): clients owe us, we owe, net; bars by age (tap a bar for the bills) and a monthly line. Payables come from the app's own bills and the **GID Payables** Google Sheet: Finance, the MD or the System Admin press **Make the payables Google Sheet** once (shared by email with Finance staff who have an email saved), then type rows in Google Sheets; Refresh reads it again.
- **S-curve (planned vs actual):** new dashboard box per project; also on the weekly report PDF and as a slide in the presentation.
- **Documents up to 500 MB:** with Google Drive on, a document PDF goes straight to Google Drive in pieces with a progress bar.
- Fixed: empty chart axis showed numbers like $0.6000001.
- Database: supabase/update-v62.sql (work_status). File helper gid-files updated (payables sheet, big uploads).

## Version 60
- **Weekly report as a presentation (approved by Jack):** open a weekly report and tap **Presentation**. Tick the slides to include, change the order with the arrows, or add your own slide (a title and points). Choose English or ខ្មែរ, then make **PDF slides** (ready to show) or a **PowerPoint** file (still editable, with real charts). The cover is plain green with the GID logo. The slide choice and order are kept on the report for next time.
- Database: supabase/update-v60.sql (weekly_reports.slides).

## Version 59
- **Remove a weekly report (asked by Jack):** open the report, tap **Remove** and give a reason. It disappears from the list (kept in the database, as for all records) and a new report can be made for the same week. The PM, the project's site engineers and QS can remove a report not yet sent to the client; the MD can remove any.
- **Weekly report PDF:** the section numbers sit centred in their green box; a long "Works completed" list continues in a second column on the right; the daily report's own headings ("I. Work Descriptions") are no longer listed as work items.
- Database: supabase/update-v59.sql (weekly_reports.removed_at, removed_by, removed_reason).

## Version 58
- **Weekly progress report for the client (approved by Jack):** Daily report → Weekly (client). After each week the PM and the project's site engineers see "Weekly report ready to check": the system has written the draft from Monday to Saturday's site reports (summary, work done, next week, issues, workers and weather, toolbox talks, inspections). They check it, type this week's % per work package (this also updates the project progress) and make the PDF in English or Khmer, then Mark sent to client.
- **Planned progress:** set once per project with "Set planned dates" (planned start and finish of each work package), in the weekly report or on the project page.
- **Photos:** always the 6 newest photos of that week. **MD review:** only the MD sees the review status; the sheet shows "Approved by" only after the MD presses Mark reviewed. No generated date on the sheet.
- Database: supabase/update-v58.sql (weekly_reports table).

## Version 57
- **Site report for any project (asked by Jack):** the project list in Site report now shows My projects first, then Other company projects, and at the bottom **Other project (type the name)**, which opens a box to type a project that is not in the system yet. The typed name shows on the report, the list, the PDF and the Telegram copy. A typed project has no site pin, so only the location is recorded.
- Database: supabase/update-v57.sql (daily_reports.project_name). The gid-files helper prints the typed name in the Telegram copy.

## Version 56
- **Role badge on the phone (asked by Jack):** on phones the name is not shown at the top right, so the GID badge (gold or green) now sits on the bottom-left corner of the profile photo there.

## Version 55
- **Report medals (approved by Jack):** staff who send their daily report on time every working day win a medal. Site team: Morning report before 09:00 and End of day report the same day. Design team: My daily work (with at least one project update) by 18:00, on Saturday by 12:00. Sundays, public holidays and approved leave do not break the streak; a missed working day starts the count again (medals already won are kept). **Bronze** = 6 working days (1 week), **Gold** = 26 (1 month), **Crown** = 78 (3 months). Counting starts on 8 December 2026.
- The medal shows on the person's photo: top right, bottom of the menu (on phones on the Menu tab), in the org chart and on the staff badge. The badge has a third card, **Report streak** (days in a row, this week, next medal, medals won, best streak).
- When someone wins a medal: a gold full-screen pop-up on their own screen (once), and a message to everyone in the company (bell and Telegram, English and Khmer), the MD too.
- **GID role badge (approved by Jack):** a small GID logo after the name of the MD, the Project Managers and the QS team (org chart, top right, bottom of the menu, and a strip on the staff card), with a light that passes over it. **Gold** for the MD, Hang Sokpanha, Taing Sivgech and Savath Sopharith; **green** for the others. The System Admin can give the gold badge to someone else by adding GOLD in Edit staff → Special roles.
- Database: supabase/update-v55.sql (medal_awards table; only the winner's own app can give a medal; Telegram heading 🏅 NEW MEDAL; GOLD tag for the three staff above).

## Version 54
- **Design daily report easier on phones (asked by Jack):** Stage is now big buttons (Concept, SD, DD, CD, Tender, IFC, As-built, Other…) and Discipline a real list (ARC, ID, FUR, STR, MEP, ELV, LS, Other…), so they open on iPhone and Android. Each item is a card: the item name on its own line (wraps), Discipline · Floor · Rev with labels, Progress with a slider and a number box, Hours. "Remove this project" link. Wider window on a computer; 16 px text so iPhone does not zoom. Telegram text unchanged.

## Version 53
- **Design daily report in the Telegram form (asked by Jack):** My daily work now follows the design team's Telegram form: 📐 header, then one block per project (🏗️ project, stage, ✅ done today with discipline · item · floor · % · rev, ⏳ next / pending, ⚠️ issue, "None" when empty), "+ Add project" for more projects, 📌 tomorrow plan. A block is made for every project where the designer has open drawings or tasks. Discipline: ARC, ID, FUR, STR, MEP, ELV, LS or their own. Hours stay as a small box on each item (for the Head of Design), never in Telegram. After Submit the report goes to the sender's own Telegram in the same layout. Reports sent before v53 keep the old layout. Database: supabase/update-v53.sql (daily_reports.design_meta); gid-files helper updated.

## Version 52
- **Map list shows work progress (asked by Jack):** the number beside each project in the dashboard map list is now its work progress ("54% done"), coloured by On track / At risk / Behind. Before, with Value selected, it was the project's share of the total contract value.
- **Staff names in Khmer (asked by Jack):** each staff member has a Name in Khmer (from HR's staff list, 42 people); when the app is in Khmer every staff name shows in Khmer, also inside sentences and in Khmer PDFs. HR, the MD and the System Admin edit it in the staff Edit form. 14 English spellings were corrected to HR's list (for example Prak Vuthy, Eng Sophea, Chomroeun Vatanak). Database: supabase/update-v52.sql (staff.name_km).

## Version 51
- **Procurement for QS, MD and System Admin (asked by Jack):** they can do the Procurement step of any request themselves (Release stock and order / Issue PO, Reject, Unit rates) and QS can also Confirm delivery of a PO. Procurement staff still get the alert; the history shows who did the step. PMs, site engineers and Finance are unchanged.

## Version 50
- **Settings boxes on phones (asked by Jack):** long text in the 4 boxes at the top of Settings wraps inside the box instead of running off it, and the boxes can no longer push the page wider than the screen (the page was off-centre on some phones). The Devices box now says "14 people signed in · 49 devices": each person counted once.

## Version 49
- **Send to my Telegram, faster and only once (asked by Jack):** all photos are fetched at the same time before anything is sent, so the text and the photo album arrive together (about 17 s before for 8 photos). One tap = one send: the button shows "Sending…" and is locked; the server also refuses the same unchanged report from the same person within 2 minutes ("Already sent a moment ago"). An edited report can be sent again at once. New small table `tg_send_lock` (supabase/update-v49.sql); the gid-files helper was updated.
- **Sign-in fixed:** after pressing Sign out, the next sign-in on the same phone no longer throws the person out after 1–2 seconds. Sign out now forgets the phone's device id, and a fresh sign-in is never undone by an old "signed out" mark. The System Admin's device sign-out still works.

## Version 48
- **Project code preview and correction (approved by Jack):** New project shows a green box with the code as you type the short name (for example GID-ORCHID-TOWER-006); the number is given automatically. **Project settings** now has **Project code · short name**: correct a wrong name and the box shows the new code and the old one crossed out. Only the name part changes; the number stays the same. Who can do it: the MD, QS, the System Admin and the project's PM (same as Project settings). The change is written in the activity log.

## Version 47
- **Satellite map (approved by Jack):** the dashboard map box now shows real satellite photos (Esri). It opens on all of Cambodia; tap a bubble or a project in the list and the map flies to the site, with a small pin, the 200 m site circle and the project card. **← All Cambodia** zooms back out. The site photos for every project are loaded in the background so a tap is quick. With no internet the old drawn map is shown instead.
- **Dashboard rearranged (approved by Jack):** 9 boxes in 5 even rows. Map full width; then Requests (tabs Waiting / Recent), Daily reports today and Checks for the MD, all the same height; then one **Sites and projects** box with tabs Progress · This week · Projects · Site visits; then Money (Spent vs billed, Spend by category); then Stock. "Today's schedule" left the dashboard (it is still in My work and This week). The chosen tab is remembered.

## Version 46
- **Project settings, who can use it (set by Jack):** the MD, QS, the System Admin and the project's PM. Only the MD or System Admin can change the PM.
- **Close-out (asked and approved by Jack):** new tab **Settings → Close-out**, for the MD and the System Admin only.
  - **Projects:** every archived project is listed. After **1 year archived** it shows "Ready to close out". **Export** makes the package: record book (PDF), data (Excel), restore file, READ ME and the photos and drawings. Choose **Google Drive** (folder GID Management / Archive / year), **Download** (one ZIP), or both. In the demo only Download works.
  - **Delete…** has 4 steps: 1 Export, 2 Check (tick "I opened the package and checked it", or Stop here), 3 Type the project code and a reason, 4 Last check, then **Delete for good**. A project whose site store still holds stock is refused until the stock is moved back.
  - After deleting, the project stays as one line in Projects → Archived ("Deleted after close-out", with where the package is). It cannot be opened or restored in the app; only its restore file can bring it back. The MD and System Admin get a message.
  - **Yearly close-out:** a year that is **2 or more years old** (for example 2024 in 2026): stock movements, leave and overtime, announcements, alerts and the activity log. Same Export and 4-step Delete. Staff, stock items and stock balances always stay.
  - **Stock balances never change:** deleted stock movements are replaced by one "Carried forward" line per item and store.
- Database: `supabase/update-v46.sql` (run on Supabase 5 Dec 2026): 4 new project columns and the close-out functions, which check on the server that the person is the MD or System Admin.

## Version 45
- **Project settings (asked by Jack):** on the project page, **Project settings** opens a window to correct the project name, client, city, start and finish dates, contract value and the **site location (GPS pin)**. The old "Site location" button is now inside it. Who can use it: the MD, QS, the System Admin and the project's PM. Only the MD or System Admin can change the PM. The project code stays fixed. Every change is written in the activity log.

## Version 44
- **Archived projects are now a tab (asked by Jack):** Projects & Tasks shows **Projects · Tasks · Archived (N)**. The old grey "Archived" button beside the search is gone. The tab shows only when at least one project is archived; Restore works from there as before.

## Version 43
- **Settings rearranged (approved by Jack):** for the System Admin, MD and backup admin, Settings now has 4 tiles at the top (System health, Devices online, Telegram linked, Last change; tap one to open it) and tabs: **Overview · Announcements · Permissions · Devices · Activity log · Files & data**. Only one topic shows at a time.
- **Activity log:** search by name or details, filter by action and by period (7 days, 30 days, all), and **Download CSV** to open it in Excel.
- HR (Announcements) and QS (What PMs see) keep their short Settings page. No rule changes; who can do what is the same.

## Version 42
- **Site reports need the phone's location (asked by Jack):** if location is turned off or not allowed, the report cannot be sent. The red bar says "Location is off: turn it on to send", and pressing Send opens a window with the steps for iPhone and Android, plus **Try again**. Reports sent away from the site (more than 200 m) still need a reason, as before. Editing a report that was already sent is not affected.

## Version 41
- **Help videos:** 17 short how-to videos (English voice, Khmer subtitles), in the new menu item **Help videos** (under Help) for everyone. Each person sees the videos for everyone plus their own team first (site engineers, designers or project managers); "All chapters" shows all 17. Videos play one after another.
- **Help video on the sign-in screen:** the link "Help video: create your account and get alerts" plays chapter 2 (create account, sign in, put GID on the phone) and chapter 3 (Telegram alerts), so new staff can set up before they sign in.
- **Fix: material request form:** typing a quantity and then tapping "+ Add item" or "Submit request" straight away now works on the first tap (before, the first tap was sometimes lost).
- The videos are in the `help/` folder (small files, about 2 MB each, so they play well on site phones). No database change.

## Version 40
- **New task, Project:** the "Project name" box now shows only when "Other project (type the name)" is chosen. Designers can choose from all of the company's projects (before, a designer who was not on a project's team saw only "Other project"). Your own tasks always show in your task list.

## Version 39
- **A designer's own tasks are only for himself:** when a designer (not the Head of Design) presses New task, "Assign to" is fixed to his own name. The Head of Design, PMs, QS and the MD can still give tasks to others.
- **Project not in the system yet:** when giving a task (New task) or adding an own task in My daily work, choose a company project or **Other project (type the name)** and type it, e.g. "DIMSUM EMPEROR". The typed name shows in the task list, in the report and in the Telegram message ("Project Name: DIMSUM EMPEROR").
- **QS can mark site reports reviewed**, like the PM, Senior Site Engineer and MD.
- Database: `supabase/update-v39.sql` (tasks.project_name), already applied.

## Version 38
- **Site report button for QS and the MD:** both can now send a site report from Daily report, like a site engineer.
- **Tasks for designers:** when QS, the MD or a PM gives out a task (Projects → Tasks → New task), they choose the project and can pick any designer (under "Design team"), even if the designer is not on that project's team. Tasks can be picked from the list or typed freely.
- **Designers add their own tasks:** in My daily work, **+ Add my own task**: pick the project, write the task, hours and progress. It is saved as the designer's own task and shows again the next day until it reaches 100%.
- **Mark reviewed on design reports:** the Head of Design, QS, the MD and the PM of a project in the report.
- **Design report to Telegram:** My daily work has "Send a copy to my Telegram" (ticked by default, remembered), and every design report has **Send to my Telegram**. The message uses the design team's layout: "Design Daily Report", the date, then each project ("Project Name: …") with its items "- item = 100%", other work, notes and "Reported by". Screenshots follow as photos.

## Version 37
- **Send to my Telegram for everyone:** anyone who opens a site report (PM, QS, MD, office staff, site engineers) has **Send to my Telegram**. The client-group message and photos go to the person who pressed it, in their own Telegram chat, ready to forward. "Reported by" still names the person who sent the report.
- **QS and the MD can edit a site report** (Edit report), like the person who sent it. The location, project, date and session still cannot change. The report shows "Edited HH:MM by <name>". An edit by QS or the MD does not send a reviewed report back to Submitted.

## Version 36
- **Demo: Telegram preview.** In the demo (sample data in the browser) nothing can reach the real GID bot. Now everyone in the demo sees the "Send a copy to my Telegram" option, and after Send a **Telegram preview** opens with the exact message and photos the bot sends in the real system, plus **Copy text**. Staff accounts work as before (real message to their own Telegram).

## Version 35
- **Unit rates on requests:** a site engineer can leave the unit price blank when he does not know it ("No rate yet" shows on the request). Whoever reviews the request at its current step (the project's PM, QS, the MD or Procurement) presses **Unit rates** on the request and types or changes the rate of each item to order. The total is worked out again and the change is written in the History (old rate → new rate, who, when). If the new total reaches USD 500 and the route had no MD step, the MD step is added before Procurement automatically. No database change.

## Version 34
- **Site report to my Telegram:** when a site engineer sends a report, the GID bot sends him a copy in his own Telegram chat, in the same layout the team sends to the client group (Project, Subject, Reminding date, Date, manpower list and total, I. Work Descriptions, II. Tomorrow's Plan, III. Site issues), followed by all the photos as an album. He forwards it to the client group: no second report to write. The option "Send a copy to my Telegram" is on the form (ticked by default, remembered per person) and shows only for people who linked Telegram. A sent report also has **Send to my Telegram** to send it again, for example after Edit report. Only the person who sent the report receives it. The "Reminding date" counts from the project's start and finish dates, and "Project" is the project's name in GID: keep both up to date. Database: `supabase/update-v34.sql`.

## Version 33
- **Copied site report kept yesterday's text (fixed):** on 4 Dec a morning report made with "Copy last report" was saved with yesterday's plan. Two causes: the send failed half-way on a weak site signal and the report was kept on the phone exactly as it was at the first press, and Send used the typing record instead of what is on the screen. Now Send always takes what is on the screen, the form is locked while sending with "Uploading photo 3 of 8…", each photo is tried 3 times, photos already uploaded are not uploaded again, and a report waiting to send can be opened and changed.
- **Edit report:** the person who sent a site report can correct it (text, workers, weather, photos and captions). The location, project, date, session and send time cannot change; the database also refuses it. The report shows "Edited 09:15". If the PM had already reviewed it, it goes back to Submitted so the PM sees the new version.
- **Sign in once:** no more signing in every day after 3 AM. Tick **Remember this device** and the app stays signed in until you sign out, the System Admin signs the device out, or the account is disabled.
- **Updates load by themselves:** when a new version is published, the app reloads by itself as soon as no window is open, and stays signed in. Database: `supabase/update-v33.sql`.
- Tell staff: you no longer need to sign in every morning (tick Remember this device once). If a report was sent wrong, open it and press **Edit report**. No Reset demo needed.

## Version 32
- **The MD is now also System Admin, with every function and no exceptions** (decided by Jack). He opens every module and every admin setting (permissions, devices, accounts, file storage), and may do every step himself: mark bills and payments Paid, approve any step of a request (not only the MD step), PM-check any variation or claim, approve his own drawings, and check twice in a row.
- Everyone else keeps the earlier rules: only Finance marks Paid, only the project's PM does the PM check, nobody approves their own drawing.
- The MD now also receives the System Admin messages, such as forgot-password requests.
- No Reset demo needed.

## Version 31
- **Site report PDF on iPhone (real fix):** the PDF waited for ever on iPhone. To draw a page, the PDF tool copied the whole app screen and waited for every picture in it; iPhone never loads the pictures that are shown only when you scroll to them, so the wait never ended. Now only the PDF page itself is copied (same look, less memory), and a page that takes more than 45 seconds shows a message instead of nothing.
- **PDF check (iPhone only):** each step of making a PDF on an iPhone is written to the activity log as "PDF check", so a problem on a real iPhone shows where it stopped.
- **Privacy policy page:** `privacy.html`, needed by Google to publish the Google Drive connection.
- Tell iPhone users: close the GID app fully once and open it again, then make the PDF; tap **Save or share PDF → Save to Files**. No Reset demo needed.

## Version 30
- **Photos and PDFs on Google Drive:** OneDrive cannot be set up from Cambodia (Microsoft Azure is not sold here), so the files can now go to a Google Drive instead. The System Admin connects it once: Settings → File storage → **Connect Google Drive** (steps in `docs/GOOGLE-DRIVE-SETUP.md`). New photos and PDFs then go to the folder **GID Management**, sorted by project, module and month. The app can only see the files it created itself (Google's `drive.file` permission). Files already in Supabase keep working. Database: `supabase/update-v30.sql`.
- **Site report PDF on iPhone:** fixed. iPhone Safari refused to put online photos into the PDF. The app now takes a fresh copy of each photo for the PDF, draws a little lighter on iPhone, and shows **Save or share PDF** (Save to Files, Telegram…) instead of an automatic download.
- **Staff badge:** the GID logo now sits in the centre of the badge, behind the name.
- Nothing to tell staff except: iPhone users now tap **Save or share PDF** after making a PDF. No Reset demo needed.

## Version 29
- **Tasks:** the MD and QS can now give out tasks too (Projects → Tasks → New task).
- **Design tasks:** when the task is for a designer, the suggestions switch to a design list (Architecture, Structure, MEP, ELV, general design). "Pick from list" has two tabs, Site work and Design, with a search box. Anyone can still type their own task.
- **Subcontractors on a project:** inside a project → Subcontractors → **Assign subcontractor**. Only the PM of that project, the MD and QS can do it (Finance no longer can).
- **PMs see only their own projects:** a PM sees the projects where they are the project's PM or listed as PM in its team. The MD, QS, Finance, Admin, System Admin, Site Manager and Head of Design still see all projects.
- **Project costs by BOQ section (Cost & Claims):** QS or the MD presses **Set BOQ budget**, picks sections from the standard list (Preliminaries, Structure works, Architectural works, MEP, ELV, Landscape) or types their own, and enters the cost amount of each. **Update BOQ budget** changes it any time (a removed section keeps what was already spent on it). **Actual** fills itself from Finance (supplier and subcontractor bills, paid requests, QS expenses). **Committed** = orders issued but not billed yet. **Forecast** = Actual + Committed. Tap a section to see the bills behind it.
- **Booked to a section:** requests, POs, subcontract contracts and QS expenses each pick their BOQ section. A Payment request must say which supplier or subcontractor is paid. A PO must have a project.
- **Add expense (QS):** amount, BOQ section, who was paid (supplier, subcontractor or another name) and a note. It goes to Finance as a bill to pay.
- **Finance → Project expenses:** every bill in one list, filtered by project, supplier, subcontractor, BOQ section and paid/unpaid, with totals.
- **Settings → Projects** (System Admin, MD, QS): choose whether PMs see only their own projects (standard) or all projects.
- **Site Manager → Senior Site Engineer:** Eng Phea now works like the site engineers and sees only the projects he is on.
- **Numbers never repeat:** the database checks every number when saving (REQ-, PO-, AP-, AR-, EV-, VO-, TC-, project codes). Supplier bills (AP) and client invoices (AR) now count separately.
- **Project codes:** GID-<short name>-001, the number running across all projects (GID-ORCHID-001, then GID-RIVER-002…). You type only the short name.
- **Photos and PDFs on OneDrive:** after the one-time setup in `docs/ONEDRIVE-SETUP.md`, the System Admin presses Settings → File storage → Connect OneDrive. New files then go to the owner's OneDrive (folder GID Management, by project and module) and open through 30-minute private links for signed-in staff only. Until then files stay in Supabase.
- Database: run `supabase/update-v29.sql`. Deploy the Edge Function `supabase/functions/gid-files` with JWT check off.
- **Staff list from the 2026 company profile:** new names and titles; five people joined (Pos Danith, Phan Chin, Lim Phala, Chhon Chhour, Na Panhapich); Tep Remy and Moeng Sopheakneath marked as left (history kept). **All staff photos are now in colour**, taken from the new org chart.
