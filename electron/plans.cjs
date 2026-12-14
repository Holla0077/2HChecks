const plans = Object.freeze({
  monthly: Object.freeze({ name: 'Monthly', days: 30, usdCents: 2000 }),
  quarterly: Object.freeze({ name: 'Quarterly', days: 90, usdCents: 5000 }),
  semiannual: Object.freeze({ name: 'Semi-Annual', days: 180, usdCents: 9000 }),
  annual: Object.freeze({ name: 'Annual', days: 365, usdCents: 15000 }),
});
const getPlan = (id) => Object.hasOwn(plans, id) ? plans[id] : undefined;
const expiresOn = (start, plan) => start + plan.days * 86_400_000;
module.exports = { getPlan, expiresOn };
