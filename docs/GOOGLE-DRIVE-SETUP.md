# Photos and PDFs on Google Drive: one-time setup

After this, every photo and PDF staff upload goes into a Google Drive, in the folder **GID Management**, sorted by project, module and month (for example `GID Management/GID-ORCHID-001 - ORCHID (OSS-ER PR)/Daily reports/2026-12/`). Staff upload exactly as before. Files already stored keep working.

The GID app gets Google's smallest Drive permission (`drive.file`): it can only see and change the files it created itself, never anything else in that Google account.

Never paste a secret into a chat, an email or a file. Only into the Supabase page in step 3.

## 1. A Google account for GID files (recommended)
Make a new Gmail account just for company files, for example `gid.files…@gmail.com`, and turn on 2-step verification. It has 15 GB free; Google One adds more if needed.

## 2. Google Cloud: make the GID client (about 10 minutes)
1. Sign in to **console.cloud.google.com** with that account → **Create project** → name `GID Management`.
2. Search **Google Drive API** → **Enable**.
3. Open **Google Auth Platform**:
   - **Branding:** app name `GID Management`, your email as support and developer contact.
   - **Audience:** user type **External**, then press **Publish app** (status must say **In production**: in Testing, Google stops the connection after 7 days).
   - **Data access:** **Add or remove scopes** → tick only `.../auth/drive.file` → **Update** → **Save**.
4. **Clients** → **Create client** → type **Web application** → name `GID Management`.
   - Authorized JavaScript origins: leave empty.
   - Authorized redirect URIs → **Add URI**:
     `https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-files/google/callback`
   - **Create**. Copy the **Client ID** and **Client secret**.

## 3. Supabase: paste the two keys (2 minutes)
1. **supabase.com/dashboard** → project **bsqbdfpgsrsostronjyv** → **Edge Functions** → **Secrets**.
2. Add `GOOGLE_CLIENT_ID` (the Client ID) and `GOOGLE_CLIENT_SECRET` (the Client secret). Save.

## 4. The app: connect (1 minute)
1. Sign in as the **System Admin** (or backup admin) → **Settings → File storage → Connect Google Drive**.
2. Choose the GID Google account. If Google says the app is not verified: **Advanced → Go to GID Management**. This is normal for a private company app.
3. Tick the permission to see, edit, create and delete **only the Google Drive files you use with this app**, then **Continue**.
4. You come back to Settings with "Google Drive connected".

## 5. Check
Make a site daily report with one photo. In Google Drive, the folder **GID Management** appears with the photo inside. Open the report in the app: the photo shows as normal.

## Good to know
- **Who can open the files:** only signed-in staff, through private links that stop working after 30 minutes.
- **Stop using Google Drive:** Settings → File storage → Stop using Google Drive. New files go back to Supabase; files already on Google Drive still open.
- **Do not delete or move** the GID Management folder or its files in Google Drive: the app finds files by their Google id, and a deleted file is gone for the app too.
- **If the Google account password changes** or someone removes GID's access in the Google account settings, press **Connect Google Drive again**.
- Every file staff open passes through Supabase on its way from Google, which counts toward Supabase's monthly traffic. Photos are made small before upload to keep this low.
