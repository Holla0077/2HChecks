# Automatic CHEQBUK license delivery

Create four one-time Stripe Payment Links in USD. Set Monthly to $20, Quarterly to $50, Semi-Annual to $90, and Annual to $150. Use quantity one and keep promotion codes disabled. Place the four link URLs on your site. Stripe Checkout collects the address used for license delivery. If your site has separate customer registration, the website integration must pass the customer's verified account email into Checkout.

Run `node fulfillment/server.cjs` on Node.js 24 with a public HTTPS endpoint and a persistent writable disk. Store these settings on the host:

- `STRIPE_LINK_MONTHLY`, `STRIPE_LINK_QUARTERLY`, `STRIPE_LINK_SEMIANNUAL`, `STRIPE_LINK_ANNUAL`: the four Stripe `plink_...` IDs.
- `STRIPE_WEBHOOK_SECRET`: signing secret for the HTTPS endpoint `/stripe/webhook`. Subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
- `STRIPE_LIVE_MODE`: `false` for test-mode Stripe events or `true` for production.
- `RESEND_API_KEY` and `LICENSE_FROM_EMAIL`: credentials and a verified sender. Test mode still sends through whichever Resend credentials you configure, so use your own buyer address for test purchases.
- `CHECKS_ISSUER_KEY`: server-only path to the private signing key that matches the desktop build.
- `FULFILLMENT_DB`: SQLite file on persistent storage. Back it up. It contains buyer email addresses and licenses.
- `PORT`: optional listener port. Defaults to 4242.

Use one service instance with a persistent database. Review email failures in server logs and Resend. An attempted delivery left unresolved for 23 hours requires manual review before resending, because Resend's deduplication window is 24 hours. Refunds do not revoke an already delivered offline license. Licenses start when fulfillment first issues them and require app version 1.3 or later.

## Customer support tickets

Set CHEQBUK_SUPPORT_ENABLED=true on the fulfillment server and expose POST /support/tickets through its HTTPS reverse proxy. The endpoint adds tickets to the support_tickets table in FULFILLMENT_DB. Restrict database access to support staff and apply rate limiting at the public reverse proxy. The process also applies a per-peer limit.

Set CHEQBUK_SUPPORT_URL to the full HTTPS endpoint when running electron/build.mjs for each edition. The app displays a ticket reference only after the server accepts and stores it. Builds without the URL have no ticket delivery.

## One-device license sign-in

Serve the fulfillment process behind HTTPS. The desktop builds take CHEQBUK_ACCOUNT_URL as the full base URL ending in /license. Route POST /license/sign-in, /license/status, and /license/sign-out to this process. All instances must use the same session database. Configure public request limits on the reverse proxy.

A License ID is the complete signed code delivered in the license file. The Stripe Checkout ID is an internal reference. The session table holds token hashes and one current session per signed license. Back up the database and keep the existing license verification key available to the service. Owner builds retain local license activation when no account URL is configured.
