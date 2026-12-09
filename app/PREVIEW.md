# Preview for Jay

The dashboard Worker is named soulnine-site.

Do this in the Cloudflare dashboard. No terminal, no card, no Paystack, and no email service.

1. **D1.** The database `soulnine-app` is already created, and its id is already in `app/wrangler.toml`. Do not change that line.
2. **Worker.** Workers & Pages → Create → Import a repository → `Wentzel007/soulnine-site`.
   - Name: `soulnine-site`
   - Production branch: `cursor/paid-app-v1-07b3`
     This is the setting that chooses the command. That branch runs Deploy (`npm run deploy`). Every other branch runs Preview (`npx wrangler preview`). Either way, the first visit creates any missing database tables.
   - Root directory: `app`
   - Build command: `npm run build`
   - Deploy command: `npm run deploy`
   - Preview command: `npx wrangler preview`
3. **Secrets** (Settings → Variables and secrets). Add each of these as a secret. The value is the character `1`:
   - `PREVIEW` = `1`
   - `ALLOW_SIMULATED_PAYMENTS` = `1`
   - `ALLOW_DEV_EMAIL_CODES` = `1`
4. **Secrets** on the same screen:
   - `ADMIN_EMAIL` = the email Jay will sign in with
   - `ADMIN_PASSWORD` = a password of at least 10 characters

   Do not add Paystack or Resend keys. Do not set `APP_URL`. The three `1` values can be secrets. A redeploy does not remove secrets.
5. Save and let it deploy. Open the `workers.dev` address Cloudflare shows (it looks like `https://soulnine-site.something.workers.dev`). If the dashboard will not accept secrets yet, wait until this deploy finishes, then add them. The build command and deploy command stay as they are. The Worker name in the dashboard must stay `soulnine-site`.

A gold bar on every page says **Preview: test mode, no real payments**. Pay does not charge a card. Password links and the admin code appear on the screen. Book downloads say Coming soon. Sign in with `ADMIN_EMAIL`. The 6-digit admin code is shown on the next page.
