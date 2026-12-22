"use strict";
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  nativeTheme,
  Menu,
} = require("electron");
const path = require("node:path"),
  fs = require("node:fs/promises");
const mac = process.platform === "darwin";
let quickStatus = "ready",
  bar,
  serial = 0,
  quick;
const sessions = new Map();
function reveal(win) {
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function show() {
  const latest = sessions.keys().next().value;
  if (latest) reveal(latest);
  else open();
}
function recent() {
  return Array.from(sessions, ([win, info]) => ({
    label: info.label,
    click: () => {
      if (!win.isDestroyed()) reveal(win);
    },
  })).slice(0, 8);
}
function makeWindow(compact = false) {
  const win = new BrowserWindow({
    show: false,
    title: compact ? "Quick Compare" : "Text Compare",
    ...(compact
      ? {
          width: 640,
          height: 390,
          frame: false,
          resizable: false,
          alwaysOnTop: true,
          skipTaskbar: true,
          fullscreenable: false,
          hasShadow: true,
        }
      : { width: 1200, height: 800, minWidth: 920, minHeight: 600 }),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#171a21" : "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  if (bar) win.webContents.on("before-input-event", bar.handleKey);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  return win;
}
function open(pair) {
  const win = makeWindow();
  const label =
    "Comparison " +
    ++serial +
    (pair ? " — " + pair.map((f) => f.name.slice(0, 32)).join(" ↔ ") : "");
  const session = { label, status: "ready" };
  sessions.set(win, session);
  win.on("focus", () => {
    sessions.delete(win);
    const others = [...sessions];
    sessions.clear();
    sessions.set(win, session);
    for (const [w, s] of others) sessions.set(w, s);
    bar?.status(session.status);
    bar?.refresh();
  });
  win.on("closed", () => {
    sessions.delete(win);
    bar?.status(sessions.values().next().value?.status || "ready");
    bar?.refresh();
  });
  win.loadFile(path.join(__dirname, "index.html")).then(() => {
    if (win.isDestroyed()) return;
    if (pair) win.webContents.send("pair", pair);
    reveal(win);
  });
  return win;
}
function createQuick() {
  quick = makeWindow(true);
  quick.on("focus", () => bar?.status(quickStatus));
  quick.on("blur", () => {
    quick.hide();
    bar?.status(sessions.values().next().value?.status || "ready");
  });
  quick.on("close", (e) => {
    if (!quitting) {
      e.preventDefault();
      quick.hide();
    }
  });
  quick.loadFile(path.join(__dirname, "index.html"), { query: { quick: "1" } });
  return quick;
}
let quitting = false;
app.on("before-quit", () => (quitting = true));
ipcMain.on("quick:hide", (e) => {
  if (e.sender === quick?.webContents) quick.hide();
});
ipcMain.on("quick:expand", (e, pair) => {
  if (
    e.sender !== quick?.webContents ||
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !pair.every((s) => typeof s === "string")
  )
    return;
  quick.hide();
  open(
    pair.map((text, i) => ({
      name: i ? "Quick modified" : "Quick original",
      text,
    })),
  );
});
ipcMain.on("comparison:status", (e, state) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (!["ready", "same", "different"].includes(state)) return;
  const info = sessions.get(win);
  if (info) info.status = state;
  if (win === quick) quickStatus = state;
  if (win?.isFocused() && (info || win === quick)) bar?.status(state);
});
async function readFile(file) {
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > 16 * 1024 * 1024)
    throw Error("Choose a text file up to 16 MiB.");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await fs.readFile(file),
  );
  if (text.includes("\0")) throw Error("Please select a UTF-8 text file.");
  return { name: path.basename(file), text };
}
async function files() {
  try {
    const first = await dialog.showOpenDialog({
      title: "Select the original or two files",
      properties: ["openFile", "multiSelections"],
    });
    if (first.canceled) return;
    const paths = first.filePaths;
    if (paths.length === 1) {
      const second = await dialog.showOpenDialog({
        title: "Select the modified file",
        properties: ["openFile"],
      });
      if (second.canceled) return;
      paths.push(second.filePaths[0]);
    }
    if (paths.length !== 2) throw Error("Choose exactly two files.");
    open(await Promise.all(paths.map(readFile)));
  } catch (e) {
    dialog.showErrorBox("Cannot compare files", e.message);
  }
}
ipcMain.handle("dialog:openFile", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: "Choose a text file",
    properties: ["openFile"],
  });
  if (canceled) return null;
  try {
    return await readFile(filePaths[0]);
  } catch (e) {
    return { error: e.message };
  }
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (app.isReady()) show();
  });
  app.whenReady().then(() => {
    if (mac) {
      bar = require("./menubar").startBar({
        open,
        show,
        recent,
        files,
        createQuick,
      });
      Menu.setApplicationMenu(
        Menu.buildFromTemplate([
          { role: "appMenu" },
          {
            label: "File",
            submenu: [
              {
                label: "New Comparison",
                accelerator: "Cmd+N",
                click: () => open(),
              },
              { label: "Quick Compare", click: bar.toggle },
              { label: "Compare Two Files…", click: files },
              { type: "separator" },
              { role: "close" },
            ],
          },
          { role: "editMenu" },
          { role: "viewMenu" },
          { role: "windowMenu" },
        ]),
      );
    }
    if (!mac || !app.getLoginItemSettings().wasOpenedAtLogin) open();
    app.on("activate", show);
  });
  app.on("window-all-closed", () => {
    if (!mac) app.quit();
  });
}
