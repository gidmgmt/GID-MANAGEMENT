# Sign in with Google and Telegram: one-time setup (version 131)

Do this once, on a computer. The two buttons stay hidden until it is done, and each button shows only when its own two values are saved.
**Never send a secret in a chat or an email.** Copy it from Google or Telegram straight into Supabase.

## 1. Google (about 10 minutes)
1. Open https://console.cloud.google.com and choose the same project you made for Google Drive.
2. Menu → **Google Auth Platform** → **Audience**: it must say **External** and **In production**. If it says Testing, press **Publish app**.
3. **Data access**: nothing to add. GID uses only the name, email address and picture.
4. **Clients** → **Create client** → type **Web application**, name `GID sign-in`. Leave the Google Drive client as it is.
5. Under **Authorized redirect URIs** add exactly: `https://gidmgmt.github.io/GID-MANAGEMENT/` (with the last `/`).
6. Press **Create**. Keep the window with the **Client ID** and **Client secret** open for step 3 below.

## 2. Telegram (about 5 minutes)
1. In Telegram open **@BotFather** → choose the GID bot → **Bot Settings** → **Login Widget** (the names can differ a little).
2. Under allowed URLs add both: `https://gidmgmt.github.io` and `https://gidmgmt.github.io/GID-MANAGEMENT/`.
3. Keep the signing method on **RS256**. It shows a **Client ID** and a **Client Secret**. The client secret is not the bot token.

## 3. Save them in Supabase
Supabase → the GID project → **Edge Functions** → **Secrets** → add these four, then Save:

| Name | Value |
|---|---|
| `LOGIN_GOOGLE_ID` | Client ID from Google |
| `LOGIN_GOOGLE_SECRET` | Client secret from Google |
| `LOGIN_TELEGRAM_ID` | Client ID from BotFather |
| `LOGIN_TELEGRAM_SECRET` | Client secret from BotFather |

## Switch a button off
Delete its two values in Supabase. Everybody can still sign in with phone number and password.

## For the developer
Database `supabase/update-v131.sql`; Edge Function `gid-login` (`supabase/functions/gid-login`, JWT check off). Order: database, function, website.
