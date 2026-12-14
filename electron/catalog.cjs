const { createPrivateKey, createPublicKey, randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const categories = new Set(["personal", "business", "cashier"]);
const banks = new Set(["chase", "wells-fargo", "regions", "bank-of-america", "citibank", "us-bank", "other"]);
const maxAssetBytes = 1024 * 1024;
const maxCatalogBytes = 32 * 1024 * 1024;

function asset(value) {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || value.length > Math.ceil(maxAssetBytes / 3) * 4 + 64) throw new Error("Design assets must be 1 MB or smaller.");
  const match = /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error("Choose a PNG or JPEG image.");
  const image = Buffer.from(match[2], "base64");
  const valid = match[1] === "png" ? image.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
    : image.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  if (!valid || image.length > maxAssetBytes) throw new Error("The image file could not be verified.");
  return value;
}

function metadata(input) {
  if (!input || typeof input.name !== "string" || !input.name.trim() || input.name.trim().length > 80) throw new Error("Enter a template name of up to 80 characters.");
  if (typeof input.description !== "string" || input.description.length > 300) throw new Error("Use a description of up to 300 characters.");
  const bank = input.checkType === "business" ? "other" : input.bank;
  if (!categories.has(input.checkType) || !banks.has(bank)) throw new Error("Choose a valid check category and bank.");
  const version = input.version ?? 1;
  const authorization = input.authorization ?? "authorized";
  if (!Number.isSafeInteger(version) || version < 1) throw new Error("Enter a positive whole number for the template version.");
  if (authorization !== "pending" && authorization !== "authorized") throw new Error("Choose a valid authorization status.");
  return { version, authorization, name: input.name.trim(), description: input.description.trim(), checkType: input.checkType, bank,
    basisId: typeof input.basisId === "string" && /^[a-z0-9-]{1,80}$/.test(input.basisId) ? input.basisId : undefined, artwork: asset(input.artwork), thumbnail: asset(input.thumbnail), enabled: input.enabled === true };
}

function createCatalog(file) {
  let pending = Promise.resolve();
  async function read() {
    try {
      const raw = await fs.readFile(file, "utf8");
      if (Buffer.byteLength(raw) > maxCatalogBytes) throw new Error("The template catalog is too large.");
      const catalog = JSON.parse(raw);
      if (!Array.isArray(catalog)) throw new Error("The template catalog is invalid.");
      return catalog;
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  }
  function change(operation) {
    const work = pending.then(async () => {
      const records = await read();
      const result = operation(records);
      const bytes = JSON.stringify(records);
      if (Buffer.byteLength(bytes) > maxCatalogBytes) throw new Error("The template catalog is full.");
      const temporary = file + ".tmp";
      await fs.writeFile(temporary, bytes, { mode: 0o600 });
      await fs.rename(temporary, file);
      return result;
    });
    pending = work.catch(() => {});
    return work;
  }
  const all = async () => { await pending; return read(); };
  return {
    all,
    active: async () => (await all()).filter(row => !row.deleted),
    save: (id, input) => change(records => {
      const validated = metadata(input);
      const previous = typeof id === "string" ? records.find(record => record.id === id && !record.deleted && !record.builtInOverride) : undefined;
      if (id && !previous) throw new Error("Template not found.");
      const sameCategory = previous?.checkType === validated.checkType;
      if (previous && !sameCategory) Object.assign(previous, { deleted: true, enabled: false });
      const row = { ...validated, id: sameCategory ? previous.id : "custom-" + randomUUID(), deleted: false };
      if (sameCategory) records[records.indexOf(previous)] = row;
      else records.push(row);
      return row;
    }),
    setBuiltInEnabled: (id, enabled) => change(records => {
      if (!/^[a-z0-9-]{1,80}$/.test(id || "") || id.startsWith("custom-") || typeof enabled !== "boolean") throw new Error("Invalid built-in template.");
      const index = records.findIndex(record => record.id === id && record.builtInOverride);
      const row = { id, builtInOverride: true, enabled, deleted: false };
      if (index >= 0) records[index] = row;
      else records.push(row);
    }),
    remove: id => change(records => {
      const row = records.find(record => record.id === id && !record.deleted && !record.builtInOverride);
      if (!row) throw new Error("Custom template not found.");
      Object.assign(row, { deleted: true, enabled: false });
    }),
  };
}

async function matchesOwnerKey(file, publicKeyFile) {
  try {
    if ((await fs.stat(file)).size > 8192) return false;
    const privateKey = createPrivateKey(await fs.readFile(file));
    const candidate = createPublicKey(privateKey).export({ type: "spki", format: "der" });
    const expected = createPublicKey(await fs.readFile(publicKeyFile)).export({ type: "spki", format: "der" });
    return candidate.equals(expected);
  } catch { return false; }
}

function installCatalogIpc({ app, ipcMain, dialog, publicKeyFile, audit = async () => {}, isLicensed = () => true, authorize }) {
  const catalog = createCatalog(path.join(app.getPath("userData"), "template-library.json"));
  const unlocked = new WeakSet();
  const watching = new WeakSet();

  function sender(event) {
    if (!isLicensed()) throw new Error("An active CHEQBUK license is required.");
    const frame = event.senderFrame;
    if (!frame || frame.parent || !frame.url.startsWith("checks://app/")) throw new Error("Template access denied.");
    return event.sender;
  }
  function admin(event) {
    const client = sender(event);
    if (!unlocked.has(client)) throw new Error("Unlock Template Manager first.");
    return client;
  }
  const handle = (channel, callback) => ipcMain.handle(channel, authorize ? async (event, ...args) => { await authorize(); return callback(event, ...args); } : callback);
  handle("catalog:read", event => {
    sender(event);
    return catalog.all();
  });
  handle("catalog:unlock", async event => {
    const client = sender(event);
    const selected = await dialog.showOpenDialog({ title: "Select your CHEQBUK owner key", properties: ["openFile"],
      filters: [{ name: "Owner key", extensions: ["pem"] }] });
    if (selected.canceled) return false;
    if (!await matchesOwnerKey(selected.filePaths[0], publicKeyFile)) throw new Error("This file is not the owner key for this installation.");
    if (client.isDestroyed() || !client.getURL().startsWith("checks://app/")) return false;
    unlocked.add(client);
    if (!watching.has(client)) {
      watching.add(client);
      client.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
        if (isMainFrame && !isInPlace) unlocked.delete(client);
      });
    }
    return true;
  });
  handle("catalog:locked", event => !unlocked.has(sender(event)));
  handle("catalog:lock", event => { unlocked.delete(sender(event)); });
  handle("catalog:admin-list", event => { admin(event); return catalog.active(); });
  function recordChange(event, action, id, work) {
    admin(event);
    return appendChange(action, id, work);
  }
  async function appendChange(action, id, work) {
    const reference = randomUUID();
    await audit(action, "requested", id, reference);
    let result;
    try { result = await work(); }
    catch (error) { await audit(action, "failed", id, reference); throw error; }
    await audit(action, "completed", result?.id ?? id, reference);
    return result;
  }
  handle("catalog:save", (event, id, input) => recordChange(event, id ? "template.update" : "template.create", id, () => catalog.save(id, input)));
  handle("catalog:builtin-status", (event, id, enabled) => recordChange(event, enabled ? "template.enable" : "template.disable", id, () => catalog.setBuiltInEnabled(id, enabled)));
  handle("catalog:delete", (event, id) => recordChange(event, "template.delete", id, () => catalog.remove(id)));
}

module.exports = { createCatalog, installCatalogIpc, matchesOwnerKey };
