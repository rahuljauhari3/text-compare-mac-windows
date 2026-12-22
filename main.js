"use strict";

const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  nativeTheme,
} = require("electron");
const path = require("path");
const fs = require("fs");

const isMac = process.platform === "darwin";
const isWin = process.platform === "win32";

function createWindow() {
  const windowOptions = {
    width: 1200,
    height: 800,
    minWidth: 920,
    minHeight: 600,
    title: "Text Compare",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#1f1f1f" : "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true,
    },
  };

  // macOS-specific options
  if (isMac) {
    windowOptions.trafficLightPosition = { x: 12, y: 12 };
    windowOptions.vibrancy = "under-window";
    windowOptions.visualEffectState = "active";
  }

  const win = new BrowserWindow(windowOptions);

  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, "index.html"));
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  // On macOS, keep app running even when all windows are closed
  // On Windows and Linux, quit the app
  if (!isMac) app.quit();
});

ipcMain.handle("dialog:openFile", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: "Choose a text file",
    properties: ["openFile"],
  });
  if (canceled) return null;
  try {
    const path = filePaths[0];
    const stat = await fs.promises.stat(path);
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024)
      throw Error("Choose a text file up to 16 MB.");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await fs.promises.readFile(path),
    );
    if (text.includes("\0")) throw Error("Please select a UTF-8 text file.");
    return { name: require("path").basename(path), text };
  } catch (e) {
    return { error: e.message };
  }
});
