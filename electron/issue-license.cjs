const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { getPlan } = require('./plans.cjs');
const { signLicense } = require('./sign-license.cjs');
const [customer, planId, output] = process.argv.slice(2);
const plan = getPlan(planId);
if (!customer?.trim() || !plan || !output?.toLowerCase().endsWith('.2hc')) {
  console.error('Usage: node electron/issue-license.cjs "Customer email" <monthly|quarterly|semiannual|annual> output.2hc');
  process.exit(1);
}
const key = fs.readFileSync(process.env.CHECKS_ISSUER_KEY || path.join(process.env.LOCALAPPDATA, '2HChecks-Licensing', 'issuer.pem'));
const { token, expiresAt } = signLicense({ customer, planId, id: randomUUID(), issuedAt: Date.now() }, key);
fs.writeFileSync(output, token + '\n', { flag: 'wx' });
console.log(plan.name + ', USD ' + plan.usdCents / 100 + ', expires ' + new Date(expiresAt).toISOString());
