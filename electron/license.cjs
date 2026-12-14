const { verify } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { TERMS, expiration } = require('./terms.cjs');
const { getPlan, expiresOn } = require('./plans.cjs');
const publicKey = fs.readFileSync(path.join(__dirname, 'license-public.pem'));

function readLicense(token, now = Date.now(), { allowExpired = false } = {}) {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const match = /^(2HC[23])\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(token.trim());
  if (!match) return null;
  const payload = Buffer.from(match[2], 'base64url');
  const signature = Buffer.from(match[3], 'base64url');
  if (signature.length !== 64 || !verify(null, payload, publicKey, signature)) return null;
  try {
    const license = JSON.parse(payload.toString('utf8'));
    if (license.product !== '2HChecks' || typeof license.customer !== 'string' ||
        typeof license.id !== 'string' || !Number.isSafeInteger(license.issuedAt) ||
        license.issuedAt > now || (!allowExpired && now >= license.expiresAt)) return null;
    if (match[1] === '2HC2') {
      if (TERMS.includes(license.months) && license.expiresAt === expiration(license.issuedAt, license.months)) {
        return { ...license, planName: license.months + '-month' };
      }
    } else {
      const plan = getPlan(license.planId);
      if (plan && license.expiresAt === expiresOn(license.issuedAt, plan)) {
        return { ...license, planName: plan.name };
      }
    }
  } catch {}
  return null;
}

const licenseFile = app => path.join(app.getPath('userData'), 'activation.2hc');

function loadLicense(app) {
  try {
    const file = licenseFile(app);
    if (fs.statSync(file).size <= 8192) return readLicense(fs.readFileSync(file, 'utf8'), Date.now(), { allowExpired: true });
  } catch {}
  return null;
}

function saveLicense(app, token) {
  const license = readLicense(token);
  if (!license) throw new Error('Enter a valid, current CHEQBUK license key.');
  const file = licenseFile(app);
  fs.writeFileSync(file + '.tmp', token.trim(), { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  return license;
}

module.exports = { loadLicense, saveLicense, readLicense };
