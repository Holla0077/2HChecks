const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const validId = value => typeof value === "string" && /^[a-z0-9-]{1,80}$/i.test(value);
const statuses = new Set(["draft", "printed", "exported"]);

function validOrder(row) {
  return row && validId(row.id) && row.checkData?.id === row.id && statuses.has(row.status)
    && typeof row.orderDate === "string";
}

async function atomicWrite(file, bytes) {
  const temporary = file + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(temporary, bytes, { flag: "wx", mode: 0o600, flush: true });
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true }).catch(() => {});
  }
}

function createOrderStore(file, safeStorage) {
  let pending = Promise.resolve();
  const encode = value => {
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows encryption is unavailable.");
    return safeStorage.encryptString(JSON.stringify(value));
  };
  async function read() {
    let bytes;
    try { bytes = await fs.readFile(file); }
    catch (error) { if (error.code === "ENOENT") return []; throw error; }
    if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows encryption is unavailable.");
    const orders = JSON.parse(safeStorage.decryptString(bytes));
    if (!Array.isArray(orders) || !orders.every(validOrder)) throw new Error("The encrypted order file could not be read.");
    return orders;
  }
  function change(transform) {
    const next = pending.then(async () => {
      const orders = await transform(await read());
      await atomicWrite(file, encode(orders));
      return orders;
    });
    pending = next.catch(() => {});
    return next;
  }
  return {
    async read() { await pending; return read(); },
    migrate(legacy) {
      if (!Array.isArray(legacy) || !legacy.every(validOrder)) throw new Error("Legacy orders could not be migrated.");
      const next = pending.then(async () => {
        try { await fs.access(file); }
        catch (error) {
          if (error.code !== "ENOENT") throw error;
          await atomicWrite(file, encode(legacy));
          return legacy;
        }
        return read();
      });
      pending = next.catch(() => {});
      return next;
    },
    save(row) {
      if (!validOrder(row)) throw new Error("Invalid order.");
      return change(orders => {
        const existing = orders.findIndex(order => order.id === row.id);
        if (existing === -1) orders.unshift(row);
        else orders[existing] = { ...row, status: orders[existing].status };
        return orders;
      });
    },
    status(id, status) {
      return change(orders => orders.map(order => order.id === id ? { ...order, status, updatedAt: new Date().toISOString() } : order));
    },
    remove(id) { return change(orders => orders.filter(order => order.id !== id)); },
    clear() { return change(() => []); },
    async backup(file) { await pending; await atomicWrite(file, encode(await read())); },
  };
}

function createAudit(file) {
  return async (action, outcome, target, reference) => {
    const entry = { at: new Date().toISOString(), action, outcome, reference };
    if (validId(target)) entry.target = target;
    await fs.appendFile(file, JSON.stringify(entry) + "\n", { mode: 0o600, flush: true });
  };
}

function installOrderIpc({ app, ipcMain, dialog, BrowserWindow, safeStorage, license, getLicense = () => license, authorize, audit }) {
  const store = createOrderStore(path.join(app.getPath("userData"), "orders.encrypted"), safeStorage);
  const active = new WeakSet();
  async function client(event) {
    const frame = event.senderFrame;
    if (!frame || frame.parent || !frame.url.startsWith("checks://app/") ) {
      throw new Error("An active CHEQBUK license is required.");
    }
    if (authorize) await authorize();
    else if (Date.now() >= (getLicense()?.expiresAt ?? 0)) throw new Error('An active CHEQBUK license is required.');
    return event.sender;
  }
  async function confirm(contents, title, text, button) {
    const parent = BrowserWindow.fromWebContents(contents);
    if (!parent) return false;
    const answer = await dialog.showMessageBox(parent, {
      type: "question", title, message: text, buttons: ["Cancel", button], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (answer.response !== 1 || contents.isDestroyed()) return false;
    if (authorize) { await authorize(); return true; }
    return Date.now() < (getLicense()?.expiresAt ?? 0);
  }
  async function run(event, work) {
    const contents = await client(event);
    if (active.has(contents)) return { allowed: false };
    active.add(contents);
    try { return await work(contents); }
    finally { active.delete(contents); }
  }
  ipcMain.handle("orders:read", async event => { await client(event); return store.read(); });
  ipcMain.handle("orders:migrate", async (event, rows) => { await client(event); return store.migrate(rows); });
  ipcMain.handle("orders:save", (event, row) => run(event, async contents => {
    if (!validOrder(row)) throw new Error("Invalid order.");
    if (!await confirm(contents, "Authorize order", "Confirm that you have the account holder’s permission to process this order.", "Authorize order")) return { allowed: false };
    return { allowed: true, orders: await store.save(row) };
  }));
  ipcMain.handle("orders:remove", async (event, id) => {
    await client(event);
    if (!validId(id)) throw new Error("Invalid order.");
    return store.remove(id);
  });
  ipcMain.handle("orders:clear", event => run(event, async contents => {
    if (!await confirm(contents, "Clear order history", "Permanently delete all saved orders from this Windows profile?", "Clear orders")) return { allowed: false };
    return { allowed: true, orders: await store.clear() };
  }));
  ipcMain.handle("orders:backup", event => run(event, async contents => {
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(contents), {
      title: "Save encrypted order backup", defaultPath: "CHEQBUK-orders.ganya-backup",
      filters: [{ name: "CHEQBUK encrypted backup", extensions: ["ganya-backup"] }],
    });
    if (result.canceled || !result.filePath) return { allowed: false };
    await store.backup(result.filePath);
    return { allowed: true };
  }));
  for (const action of ["print", "export"]) {
    ipcMain.handle("orders:" + action, (event, id) => run(event, async contents => {
      if (!validId(id) || !(await store.read()).some(order => order.id === id)) throw new Error("Save this order before processing it.");
      const reference = randomUUID();
      const printing = action === "print";
      if (!await confirm(contents, printing ? "Authorize print job" : "Authorize PDF export",
        printing ? "Confirm that you have permission to print this order." : "Confirm that you have permission to save this PDF. It contains sensitive financial information.",
        printing ? "Continue to print" : "Allow export")) {
        await audit(action, "declined", id, reference);
        return { allowed: false };
      }
      await audit(action, "authorized", id, reference);
      if (!printing) return { allowed: true, orders: await store.status(id, "exported") };
      const outcome = await new Promise(resolve => {
        const closed = () => resolve("interrupted");
        contents.once("destroyed", closed);
        try {
          contents.print({ printBackground: true, margins: { marginType: "none" }, pageSize: "Letter" },
            (success, reason) => {
              contents.removeListener("destroyed", closed);
              resolve(success ? "submitted" : /cancel/i.test(reason || "") ? "cancelled" : "failed");
            });
        } catch {
          contents.removeListener("destroyed", closed);
          resolve("failed");
        }
      });
      await audit(action, outcome, id, reference);
      if (outcome === "failed") throw new Error("Windows could not submit the print job.");
      return outcome === "submitted" ? { allowed: true, orders: await store.status(id, "printed") } : { allowed: false };
    }));
  }
}

module.exports = { createOrderStore, createAudit, installOrderIpc };
