# Set up the members app

This folder is the members area for app.soulnine.app. It is a separate Cloudflare project from the public quiz. Do not deploy it from the quiz build, and do not attach soulnine.app to it.

You need a Cloudflare account (the paid Workers plan, about $5 a month, because sign-in hashes passwords), a Paystack account, and a Resend account.

## Cloudflare

1. Create a D1 database named `soulnine-app`. Copy its database id into `database_id` in `wrangler.toml`.
2. Create a private R2 bucket named `soulnine-files`.
3. Create a Worker named `soulnine-app` from this `app` folder. Build command: `npm ci && npm run build`. Deploy command: `npx wrangler deploy`. Root directory: `app`.
4. Attach the domain `app.soulnine.app` to that Worker in the dashboard. Do not add a route in this file.
5. Apply the database tables: `npx wrangler d1 migrations apply soulnine-app --remote` from this folder.
6. Set these secrets (they never go in the file):

| Secret | Where it comes from |
|---|---|
| `ADMIN_EMAIL` | Jay's sign-in email |
| `ADMIN_PASSWORD` | A long password. Used only to create the admin the first time. |
| `PAYSTACK_SECRET_KEY` | Paystack test secret (`sk_test_...`) until launch, then the live secret |
| `PAYSTACK_PUBLIC_KEY` | Paystack test public key, then the live one |
| `RESEND_API_KEY` | Resend (`re_...`) |
| `TURNSTILE_SITE_KEY` | Optional Cloudflare Turnstile site key |
| `TURNSTILE_SECRET_KEY` | Optional Turnstile secret |

`APP_URL`, `PUBLIC_SITE_URL` and `EMAIL_FROM` are already in `wrangler.toml`. Point `EMAIL_FROM` at an address Resend is allowed to send from, such as `Soul Nine <hello@soulnine.app>`.

Leave `ALLOW_SIMULATED_PAYMENTS`, `ALLOW_DEV_EMAIL_CODES`, `FIXTURE_EMAIL` and `FIXTURE_PASSWORD` unset on the live worker.

## Paystack

Use test mode until the business is approved. In the Paystack dashboard, set the webhook to `https://app.soulnine.app/api/paystack/webhook` and copy the secret into `PAYSTACK_SECRET_KEY`. The app checks the signature and then checks the amount with Paystack. At launch, replace the test keys with live keys. The price stays R199.

## Resend

Verify the sending domain `soulnine.app` and put the API key in `RESEND_API_KEY`. The free tier is enough to start. Password links, the welcome email, the R40 code and the admin sign-in code all go through it.

## Try it on your computer

From this folder: `npm ci`, copy `.dev.vars.example` to `.dev.vars`, fill in the admin email and password, then `npm run dev`. Open `http://127.0.0.1:4323`.

## Before launch

Swap in live Paystack keys, turn off the local helper flags, upload Book 2, Book 3 and the films in Admin → Files and the lesson editor, and read the privacy, terms and refund pages with a lawyer. Register as Information Officer. Run one real test purchase and one refund.
