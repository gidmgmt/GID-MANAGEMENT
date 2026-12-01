# Photos and PDFs on OneDrive: one-time setup

After this, every photo and PDF staff upload goes into your OneDrive, in the folder **GID Management**, sorted by project and module (for example `GID Management/GID-ORCHID-001/Daily reports/2026-12/`). Staff upload exactly as before.

Never paste a secret into a chat, an email or a file. Only into the Supabase page in step 4.

## 1. Microsoft: register the app (about 10 minutes)

1. Open **portal.azure.com** and sign in with the Microsoft account that owns the OneDrive.
   - If Microsoft asks you to create a free Azure account first, do it. It may ask for a card to check who you are. Registering an app costs nothing.
2. In the search bar at the top, type **App registrations** and open it. Press **New registration**.
3. Fill in:
   - **Name:** `GID Management`
   - **Supported account types:** *Accounts in any organizational directory and personal Microsoft accounts* (or *Personal Microsoft accounts only* if it is offered)
   - **Redirect URI:** choose **Web**, and paste
     `https://bsqbdfpgsrsostronjyv.supabase.co/functions/v1/gid-files/callback`
   - Press **Register**.
4. On the page that opens, copy **Application (client) ID**. You need it in step 2 below.
5. Left menu → **Certificates & secrets** → **New client secret** → description `GID`, expires **24 months** → **Add**.
   Copy the **Value** straight away: Microsoft shows it only once.
6. Left menu → **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated permissions** → tick
   `Files.ReadWrite`, `User.Read` and `offline_access` → **Add permissions**.

## 2. Supabase: paste the two keys (2 minutes)

1. Open **supabase.com/dashboard** → project **bsqbdfpgsrsostronjyv**.
2. Left menu → **Edge Functions** → **Secrets** (in some versions: Project Settings → Edge Functions).
3. Add two secrets:
   - Name `MS_CLIENT_ID`, value = the Application (client) ID
   - Name `MS_CLIENT_SECRET`, value = the secret Value
4. Save.

## 3. The app: connect (1 minute)

1. Sign in as the **System Admin** (or backup admin).
2. **Settings → File storage → Connect OneDrive**.
3. Microsoft opens: sign in with the **same Microsoft account** as in step 1, and press **Accept**.
4. You come back to Settings with "OneDrive connected". From now on new photos and PDFs go to OneDrive.

## Good to know

- **Who can open the files:** only signed-in staff, through private links that stop working after 30 minutes.
- **The secret expires after 24 months.** Before then, make a new one (step 1.5) and replace `MS_CLIENT_SECRET` in Supabase (step 2).
- **Stop using OneDrive:** Settings → File storage → Stop using OneDrive. New files go back to Supabase. Files already on OneDrive still open.
- **Files are in your personal account.** Keep that account safe (strong password, two-step sign-in). If the account is closed or locked, the app cannot open those files.
- Microsoft sells Microsoft 365 Personal for home use. Check Microsoft's terms for company files. Microsoft 365 Business works the same way if you move later.
