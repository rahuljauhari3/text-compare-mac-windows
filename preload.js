const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("api", {
  openFile: () => ipcRenderer.invoke("dialog:openFile"),
  onPair: (fn) => ipcRenderer.on("pair", (_, pair) => fn(pair)),
  status: (value) => ipcRenderer.send("comparison:status", value),
  hide: () => ipcRenderer.send("quick:hide"),
  expand: (pair) => ipcRenderer.send("quick:expand", pair),
});
