const TERMS = [3, 6, 12];

function expiration(start, months) {
  const expiry = new Date(start);
  const day = expiry.getUTCDate();
  expiry.setUTCDate(1);
  expiry.setUTCMonth(expiry.getUTCMonth() + months);
  const lastDay = new Date(expiry);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  expiry.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return expiry.getTime();
}

module.exports = { TERMS, expiration };
