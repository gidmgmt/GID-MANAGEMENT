# The daily backup (version 138)

Every night at 02:00 GID makes a locked copy of the whole database.

| Where | How long |
|---|---|
| Google Drive, folder GID Management → Backup | The last 30 days, and the first copy of every month |
| Telegram of the person who made the recovery key | Every Sunday; it stays until you delete the message |

A copy opens only with the **recovery key file**. The server has only the half that locks, so nobody who gets into Supabase or Google Drive can read a copy. If the key file is lost, the copies are lost too: keep it on two USB sticks in two safe places.

## Switch it on (once, on a computer)
1. Settings → **Backup** → **Make the recovery key**.
2. **Save the key file**, then choose the same file in step 2.
3. Copy the file to two USB sticks. Type your GID password and press **Turn on the backup**.
4. Press **Back up now**. After about a minute the list shows **Done**.
5. Download that copy from Google Drive, press **Test a copy**, and choose the copy and the key file. GID shows how many projects, staff and reports are inside.

Repeat step 5 every few months.

## What is in a copy
All tables of the app, the accounts (passwords only in scrambled form) and the chat messages. Once a month a second file, GID-photos-…, holds the old photos that are still in Supabase storage.
Not in it: photos and PDFs on Google Drive (they are already there), secret keys (Telegram, email, Google), and open sign-ins. After a restore everybody signs in again.

## Restore (for the developer)
Use a new Supabase project. The script stops by itself when the database already has accounts, projects or an activity log.

1. New project → SQL Editor → run `supabase/schema.sql`.
2. On the computer of the person who has the key file: `node tools/restore-backup.mjs <copy.gidbak> <key.txt> > restore.sql`, then run `restore.sql`. Delete `restore.sql` afterwards, because it is not locked.
3. Old photos: the same command with the newest GID-photos file writes them into a folder. Upload them to the storage bucket `gid-demo-files` with the same names.
4. Set the secret keys again (SETUP.md, "Where the keys are"), deploy the Edge Functions, put the new address in `config.js`.

## When the person with the key leaves or changes role
The MD or the System Admin presses **Make a new recovery key** the same day. Older copies still open with the old key, so take back the USB sticks too.

## If it fails
The MD, the System Admin and the backup admin get a Telegram message at 03:30 when there is no good copy from the last 26 hours. Settings → Backup shows why. The usual reason: Google Drive must be connected again (Settings → Files & data).
