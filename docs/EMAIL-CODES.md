# Sign-in codes by email: setup (version 136)

The emails go through **Resend**, the service that already sends the "Forgot password" email. No new password or key is needed.

**Now, without a web domain:** Resend sends only to the owner of the Resend account (the setting `admin_email`). That person gets the codes by email; everybody else keeps getting them by Telegram.

**For everybody: an own web domain**
1. Buy a domain (for example from Cloudflare or Namecheap). It is paid each year.
2. https://resend.com/domains → **Add domain** → type the name. Resend shows a few lines to copy.
3. Copy those lines into the DNS page of the shop where the domain was bought, then press **Verify** in Resend.
4. Tell Claude the domain name. Claude saves the sender (`private.settings`, `email_from`, for example `GID Management <gid@your-domain>`) and sends one test.
5. The MD, System Admins, backup admin and HR each open My account → **Sign-in codes** → **Add email**.

Switch on or off: `private.settings`, `mail_on` = 1, or delete it. When it is off, the codes go to Telegram again. First make sure all of them have Telegram linked; somebody without it needs an emergency code (`private.give_code`).
Limits of the free Resend plan: 100 emails a day, 3,000 a month.
The undo file forgets the saved addresses and does not bring back old backup codes.
After an account was in the wrong hands: reset the password, then the person checks the address under Sign-in codes.
