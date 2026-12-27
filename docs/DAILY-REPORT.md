# The daily executive report (version 145)

**What it is.** Every working day at 18:30 the system collects the day from all projects and makes one PDF of about 3 pages and sends it: the **daily report** (what needs action and by whom, projects, money; every site with 4 photos; design and office). Two longer files from the same facts stay in the app:
1. **Full document** (A4 pages): every table without cutting, and every site and design report word for word.
2. **Presentation** (slides, in the look of the weekly client report).

They can show: the day in short, waiting for a decision, progress, money, budget by project, claims, upcoming invoices, stock and deliveries, problems, leave and reports, design team and drawings, quality and safety, new business, the plan for the next working day, and all photos of the team's reports, project by project.

**Choose what to show.** Settings → Daily report (MD and System Admin): 20 parts, one tick for each of the three files, and which file goes to Telegram (normally the daily report). A part that is off in all files is not kept for that day. When a money part is off, its figures also leave the summary, the problems and the plan.

**Who gets it.** The MD, the System Admin, every QS and every project manager. All get the same report. It comes to Telegram. Who has no Telegram linked gets an alert in the app.

**In GID Chat.** The system keeps a group "Daily executive report" with exactly the same people and posts one message a day with a button that opens the report (on or off in Settings → Daily report). On the page, "Send to chat" puts the same card in any chat; people who may not read the report cannot open it.

**In the app.** Menu → Executive report: read any day as daily report, full document or presentation, show the slides full screen, download the PDF, send it to your own Telegram, or see "Today so far".

**Good to know**
- No report on Sundays and public holidays. The next report covers those days too.
- A report sent after 18:30 (for example Overtime) is in the report of the next working day.
- A part with nothing to report has no slide and no heading. It is named in one line on "Today at a glance".

## For the developer
1. Deploy the Edge Function `gid-daily` (JWT check off) with `index.ts`, `proto.js`, `parts.js`, `facts.js`, `slides.js`, `document.js`, `short.js` and `payables_xlsx.js` (the real file from `gid-files`). No new secrets.
2. Run `supabase/update-v144.sql` and then `supabase/update-v145.sql`. From then on it runs by itself at 18:30.
3. Put version 145 of the app online.

Stop it: `supabase/undo-v144.sql`. Look at the sendings: `select * from private.exec_sends order by at desc`.
