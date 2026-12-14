const { verify } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { TERMS, expiration } = require('./terms.cjs');
const { getPlan, expiresOn } = require('./plans.cjs');
const publicKey = fs.readFileSync(path.join(__dirname, 'license-public.pem'));

function readLicense(token, now = Date.now()) {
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
        license.issuedAt > now || now >= license.expiresAt) return null;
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

async function activate(app, dialog) {
  const storage = path.join(app.getPath('userData'), 'activation.2hc');
  const load = (file) => {
    if (fs.statSync(file).size > 8192) throw new Error('License file is too large');
    return fs.readFileSync(file, 'utf8');
  };
  try {
    const saved = readLicense(load(storage));
    if (saved) return saved;
  } catch {}
  for (;;) {
    const selection = await dialog.showOpenDialog({
      title: 'Activate GANYA — select your license file',
      buttonLabel: 'Activate',
      properties: ['openFile'],
      filters: [{ name: 'GANYA license', extensions: ['2hc'] }],
    });
    if (selection.canceled) return null;
    let token;
    try { token = load(selection.filePaths[0]); } catch {}
    const license = readLicense(token);
    if (license) {
      fs.mkdirSync(path.dirname(storage), { recursive: true });
      fs.writeFileSync(storage + '.tmp', token);
      fs.renameSync(storage + '.tmp', storage);
      return license;
    }
    await dialog.showMessageBox({
      type: 'error', title: 'Invalid license',
      message: 'This file could not activate GANYA. Select a current GANYA license file.',
    });
  }
}

module.exports = { activate, readLicense };
