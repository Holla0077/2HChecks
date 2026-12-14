const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ganyaCatalog", {
  read: () => ipcRenderer.invoke("catalog:read"),
  isLocked: () => ipcRenderer.invoke("catalog:locked"),
  unlock: () => ipcRenderer.invoke("catalog:unlock"),
  lock: () => ipcRenderer.invoke("catalog:lock"),
  list: () => ipcRenderer.invoke("catalog:admin-list"),
  save: (id, input) => ipcRenderer.invoke("catalog:save", id, input),
  setBuiltInEnabled: (id, enabled) => ipcRenderer.invoke("catalog:builtin-status", id, enabled),
  remove: id => ipcRenderer.invoke("catalog:delete", id),
});

contextBridge.exposeInMainWorld("ganyaOrders", {
  migrate: rows => ipcRenderer.invoke("orders:migrate", rows),
  save: row => ipcRenderer.invoke("orders:save", row),
  remove: id => ipcRenderer.invoke("orders:remove", id),
  clear: () => ipcRenderer.invoke("orders:clear"),
  backup: () => ipcRenderer.invoke("orders:backup"),
  print: id => ipcRenderer.invoke("orders:print", id),
  export: id => ipcRenderer.invoke("orders:export", id),
});

contextBridge.exposeInMainWorld("ganyaUpdates", {
  check: () => ipcRenderer.invoke("updates:check"),
});
