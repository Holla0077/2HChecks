const { sign, createPublicKey } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { getPlan, expiresOn } = require('./plans.cjs');

function signLicense({ customer, id, issuedAt, planId }, privateKey) {
  const plan = getPlan(planId);
  if (!plan || typeof customer !== 'string' || !customer.trim() || customer.length > 254 ||
      typeof id !== 'string' || !id || id.length > 254 || !Number.isSafeInteger(issuedAt)) {
    throw new Error('Invalid license details');
  }
  const publicKey = fs.readFileSync(path.join(__dirname, 'license-public.pem'), 'utf8');
  if (createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).trim() !== publicKey.trim()) {
    throw new Error('The signing key does not match this app');
  }
  const expiresAt = expiresOn(issuedAt, plan);
  const payload = Buffer.from(JSON.stringify({ product: '2HChecks', customer: customer.trim(), id, planId, issuedAt, expiresAt }));
  return { expiresAt, token: '2HC3.' + payload.toString('base64url') + '.' + sign(null, payload, privateKey).toString('base64url') };
}
module.exports = { signLicense };
