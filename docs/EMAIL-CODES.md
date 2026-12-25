# Sign-in codes by email: one-time setup (version 136)

GID needs its own Gmail account to send the codes. Until the last step here, codes keep coming by Telegram.
**Never send a password in a chat or an email.** Copy it straight into Supabase.

1. Make a **new** Gmail account only for GID (not your own). Name: `GID Management`.
2. In that account open https://myaccount.google.com/security and turn on **2-Step Verification**.
3. Open https://myaccount.google.com/apppasswords, type the name `GID` and press **Create**. Google shows 16 letters once.
4. Supabase → the GID project → **Edge Functions** → **Secrets** → add these two, then Save:

| Name | Value |
|---|---|
| `MAIL_USER` | the new Gmail address |
| `MAIL_PASS` | the 16 letters |

5. Tell Claude "saved". Claude checks that Gmail accepts them, switches the emails on (`private.settings`, `mail_on` = 1) and sends one test.
6. The MD, System Admins, backup admin and HR each open My account → **Sign-in codes** → **Add email**.

A changed password on that Gmail account ends the 16 letters: make new ones and save them again. Gmail allows far more emails a day than GID needs.
Stop the emails: delete the setting `mail_on`. The codes go to Telegram again. First make sure all of them have Telegram linked; somebody without it needs an emergency code (`private.give_code`).
The undo file forgets the saved addresses and does not bring back old backup codes.
After an account was in the wrong hands: reset the password, then the person checks the address under Sign-in codes.
