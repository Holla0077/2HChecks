const { randomBytes, createHash } = require("node:crypto");
const { readLicense } = require("../electron/license.cjs");

const hash = token => createHash("sha256").update(token).digest("hex");

function createLicenseSessions(db, verify = readLicense, now = Date.now) {
  db.exec("CREATE TABLE IF NOT EXISTS license_sessions (license_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, plan TEXT NOT NULL)");
  const replace = db.prepare("INSERT INTO license_sessions (license_id,token_hash,expires_at,plan) VALUES (?,?,?,?) ON CONFLICT(license_id) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at, plan=excluded.plan");
  const find = db.prepare("SELECT expires_at AS expiresAt, plan FROM license_sessions WHERE token_hash=? AND expires_at>?");
  const remove = db.prepare("DELETE FROM license_sessions WHERE token_hash=?");
  return {
    signIn(licenseId) {
      const license = verify(licenseId, now());
      if (!license) return null;
      const token = randomBytes(32).toString("base64url");
      replace.run(license.id, hash(token), license.expiresAt, license.planName);
      return { token, active:true, expiresAt:license.expiresAt, plan:license.planName };
    },
    status(token) {
      if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
      const session = find.get(hash(token), now());
      return session ? { ...session, active:true } : null;
    },
    signOut(token) {
      if (typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token)) remove.run(hash(token));
    },
  };
}

module.exports = { createLicenseSessions };
