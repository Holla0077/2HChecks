const fs = require("node:fs/promises");
const path = require("node:path");

const signedOut = { active:false, expiresAt:null, plan:null };

function createOnlineAccount({ app, safeStorage, net, endpoint }) {
  const base = endpoint ? new URL(endpoint.endsWith("/") ? endpoint : endpoint + "/") : null;
  if (base && (base.protocol !== "https:" || base.username || base.password || base.search || base.hash)) {
    throw new Error("The CHEQBUK sign-in URL must use HTTPS.");
  }
  const file = path.join(app.getPath("userData"), "online-session.encrypted");
  let session;
  let wasReplaced = false;
  let pending = Promise.resolve();

  function serialize(work) {
    const next = pending.then(work);
    pending = next.catch(() => {});
    return next;
  }
  async function request(action, body, token) {
    if (!base) throw new Error("Online sign-in is not configured for this build.");
    let response;
    try {
      response = await net.fetch(new URL(action, base).href, {
        method:"POST", redirect:"error", signal:AbortSignal.timeout(8000),
        headers: { "Content-Type":"application/json", ...(token ? { Authorization:"Bearer " + token } : {}) },
        body:JSON.stringify(body),
      });
    } catch { throw new Error("Unable to reach the CHEQBUK sign-in service."); }
    if (response.status === 401) return null;
    if (!response.ok) throw new Error("The CHEQBUK sign-in service is unavailable.");
    return action === "sign-out" ? null : response.json();
  }

  return {
    async load() {
      try {
        const token = safeStorage.decryptString(await fs.readFile(file));
        if (/^[A-Za-z0-9_-]{43}$/.test(token)) session = token;
      } catch {}
    },
    status() {
      return serialize(async () => {
        if (!session) return wasReplaced ? { ...signedOut, reason: 'replaced' } : signedOut;
        try {
          const status = await request("status", {}, session);
          if (status) return status;
          session = undefined;
          wasReplaced = true;
          await fs.rm(file, { force:true });
          return { ...signedOut, reason:"replaced" };
        } catch { return { ...signedOut, reason:"offline" }; }
      });
    },
    signIn(licenseId) {
      return serialize(async () => {
        if (typeof licenseId !== "string" || !licenseId.trim() || licenseId.length > 8192) throw new Error("Enter your CHEQBUK license ID.");
        const result = await request("sign-in", { licenseId:licenseId.trim() });
        if (!result) throw new Error("This CHEQBUK license ID is invalid or expired.");
        const { token, active, expiresAt, plan } = result;
        if (!/^[A-Za-z0-9_-]{43}$/.test(token || "") || active !== true || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
          throw new Error("The sign-in service returned an invalid session.");
        }
        await fs.writeFile(file + ".tmp", safeStorage.encryptString(token), { mode:0o600 });
        await fs.rename(file + ".tmp", file);
        session = token;
        wasReplaced = false;
        return { active, expiresAt, plan };
      });
    },
    signOut() {
      return serialize(async () => {
        const current = session;
        session = undefined;
        wasReplaced = false;
        await fs.rm(file, { force:true });
        if (current) await request("sign-out", {}, current).catch(() => {});
        return signedOut;
      });
    },
  };
}

module.exports = { createOnlineAccount };
