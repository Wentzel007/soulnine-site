# Preview for Jay

Do this in the Cloudflare dashboard. No terminal, no card, no Paystack, and no email service.

1. **D1.** Workers & Pages → D1 → Create. Name it `soulnine-app`. Copy the database id.
2. **One line in GitHub.** On branch `cursor/paid-app-v1-07b3`, open `app/wrangler.toml` and replace the placeholder id:

   `database_id = "00000000-0000-0000-0000-000000000001"`

   Save that to the same branch. Do not change anything else in the file.
3. **Worker.** Workers & Pages → Create → Import a repository → `Wentzel007/soulnine-site`.
   - Name: `soulnine-app`
   - Production branch: `cursor/paid-app-v1-07b3`
   - Root directory: `app`
   - Build command: `npm run build`
   - Deploy command: `npm run deploy`
4. **Variables** (Settings → Variables and secrets). Add these as plain variables, not secrets:
   - `PREVIEW` = `1`
   - `ALLOW_SIMULATED_PAYMENTS` = `1`
   - `ALLOW_DEV_EMAIL_CODES` = `1`
5. **Secrets** on the same screen:
   - `ADMIN_EMAIL` = the email Jay will sign in with
   - `ADMIN_PASSWORD` = a password of at least 10 characters

   Do not add Paystack or Resend keys. Do not set `APP_URL`.
6. Save and let it deploy. Open the `workers.dev` address Cloudflare shows (it looks like `https://soulnine-app.something.workers.dev`).

A gold bar on every page says **Preview: test mode, no real payments**. Pay does not charge a card. Password links and the admin code appear on the screen. Book downloads say Coming soon. Sign in with `ADMIN_EMAIL`. The 6-digit admin code is shown on the next page.
