# The daily executive report (version 144)

**What it is.** Every working day at 18:30 the system collects the day from all projects and makes one presentation: the day in short, waiting for a decision, progress, money, budget by project, claims, upcoming invoices, stock and deliveries, problems, leave and reports, design team and drawings, quality and safety, new business, the plan for the next working day, and all photos of the team's reports, project by project.

**Who gets it.** The MD, the System Admin, every QS and every project manager. All get the same report. It comes as a PDF in Telegram. Who has no Telegram linked gets an alert in the app.

**In the app.** Menu → Executive report: read any day, show it full screen, download the PDF, send it to your own Telegram, or see "Today so far".

**Good to know**
- No report on Sundays and public holidays. The next report covers those days too.
- A report sent after 18:30 (for example Overtime) is in the report of the next working day.
- A part with nothing to report has no slide. It is named in one line on "Today at a glance".

## For the developer
1. Deploy the Edge Function `gid-daily` (JWT check off) with `index.ts`, `proto.js`, `facts.js`, `slides.js` and `payables_xlsx.js` (the real file from `gid-files`). No new secrets.
2. Run `supabase/update-v144.sql`. From then on it runs by itself at 18:30.
3. Put version 144 of the app online.

Stop it: `supabase/undo-v144.sql`. Look at the sendings: `select * from private.exec_sends order by at desc`.
