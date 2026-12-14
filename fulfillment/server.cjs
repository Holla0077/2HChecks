const { createServer } = require('node:http');
const { createHmac, timingSafeEqual } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { getPlan } = require('../electron/plans.cjs');
const { signLicense } = require('../electron/sign-license.cjs');

function authenticate(body, header, secret, now = Date.now()) {
  const fields = (header || '').split(',').map(field => field.trim().split('='));
  const timestamp = fields.find(([name]) => name === 't')?.[1];
  if (!/^\d+$/.test(timestamp || '') || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(body).digest();
  return fields.some(([name, value]) => name === 'v1' && /^[a-f0-9]{64}$/i.test(value || '') &&
    timingSafeEqual(expected, Buffer.from(value, 'hex')));
}

function createFulfillment({ db, links, privateKey, send, live, now = Date.now }) {
  db.exec(`CREATE TABLE IF NOT EXISTS fulfillment (
    session TEXT PRIMARY KEY, recipient TEXT NOT NULL, attachment TEXT NOT NULL,
    plan TEXT NOT NULL, expires INTEGER NOT NULL, first_attempt INTEGER,
    sent INTEGER
  )`);
  const select = db.prepare('SELECT * FROM fulfillment WHERE session = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO fulfillment (session, recipient, attachment, plan, expires) VALUES (?, ?, ?, ?, ?)');
  const start = db.prepare('UPDATE fulfillment SET first_attempt = ? WHERE session = ? AND first_attempt IS NULL');
  const finish = db.prepare('UPDATE fulfillment SET sent = ? WHERE session = ?');

  return async function fulfill(event) {
    if (event.livemode !== live || !['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return;
    const order = event.data?.object;
    if (order?.mode !== 'payment' || order.payment_status !== 'paid') return;
    const planId = links.get(order.payment_link);
    if (!planId) return;
    const plan = getPlan(planId);
    if (order.currency !== 'usd' || order.amount_subtotal !== plan.usdCents ||
        order.total_details?.amount_discount > 0 || order.amount_total < plan.usdCents) {
      throw new Error('Checkout amount does not match the configured plan');
    }
    const recipient = order.customer_details?.email;
    if (!/^cs_[a-zA-Z0-9_]+$/.test(order.id || '') || typeof recipient !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || recipient.length > 254) {
      throw new Error('Invalid checkout session or buyer email');
    }
    let row = select.get(order.id);
    if (!row) {
      const { token, expiresAt } = signLicense({ customer: recipient, id: order.id, issuedAt: now(), planId }, privateKey);
      insert.run(order.id, recipient, Buffer.from(token + '\n').toString('base64'), plan.name, expiresAt);
      row = select.get(order.id);
    }
    if (row.sent !== null) return;
    start.run(now(), order.id);
    row = select.get(order.id);
    // Resend guarantees idempotency for 24 hours. Require manual review after that window.
    if (now() - row.first_attempt >= 23 * 60 * 60 * 1000) throw new Error('Delivery requires manual review: ' + order.id);
    await send(row);
    finish.run(now(), order.id);
  };
}

function main() {
  const required = name => {
    if (!process.env[name]) throw new Error('Missing environment variable ' + name);
    return process.env[name];
  };
  const stripeSecret = required('STRIPE_WEBHOOK_SECRET');
  const apiKey = required('RESEND_API_KEY');
  const from = required('LICENSE_FROM_EMAIL');
  const liveMode = required('STRIPE_LIVE_MODE');
  if (!['true', 'false'].includes(liveMode)) throw new Error('STRIPE_LIVE_MODE must be true or false');
  const links = new Map();
  for (const planId of ['monthly', 'quarterly', 'semiannual', 'annual']) {
    const link = required('STRIPE_LINK_' + planId.toUpperCase());
    if (!/^plink_[a-zA-Z0-9]+$/.test(link) || links.has(link)) throw new Error('Invalid or duplicate Payment Link ID for ' + planId);
    links.set(link, planId);
  }
  const privateKey = readFileSync(required('CHECKS_ISSUER_KEY'));
  const db = new DatabaseSync(required('FULFILLMENT_DB'));
  const fulfill = createFulfillment({ db, links, privateKey, live: liveMode === 'true', send: async row => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Idempotency-Key': '2hchecks/' + row.session },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from, to: [row.recipient], subject: 'Your GANYA activation license',
        text: 'Thank you for purchasing GANYA ' + row.plan + '. Open GANYA and select the attached license file at activation. It expires on ' + new Date(row.expires).toISOString() + '.',
        attachments: [{ filename: 'GANYA-license.2hc', content: row.attachment }],
      }),
    });
    if (!response.ok) throw new Error('Resend API failed with HTTP ' + response.status);
  } });
  createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/stripe/webhook') { res.writeHead(404).end(); return; }
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 256 * 1024) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      if (!authenticate(body, req.headers['stripe-signature'], stripeSecret)) { res.writeHead(400).end(); return; }
      await fulfill(JSON.parse(body.toString('utf8')));
      res.writeHead(204).end();
    } catch (error) {
      console.error('Fulfillment failed:', error.message);
      res.writeHead(503).end();
    }
  }).listen(Number(process.env.PORT || 4242), '0.0.0.0');
}

if (require.main === module) main();
module.exports = { authenticate, createFulfillment };
