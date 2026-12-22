const {
  app,
  Tray,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
} = require("electron");
const path = require("path"),
  fs = require("fs"),
  assert = require("assert/strict");
app.setPath(
  "userData",
  fs.mkdtempSync(path.join(app.getPath("temp"), "text-compare-test-")),
);
let menu,
  tray,
  clip = "Alpha",
  err = [];
const orig = Tray.prototype.setContextMenu;
Tray.prototype.setContextMenu = function (m) {
  menu = m;
  tray = this;
  return orig.call(this, m);
};
clipboard.readText = () => clip;
dialog.showOpenDialog = async () => ({
  canceled: false,
  filePaths: [path.resolve("package.json"), path.resolve("stage.js")],
});
app.on("web-contents-created", (_, c) => {
  c.on("console-message", (e) => {
    if (e.level === "error") err.push(e.message);
  });
});
const sleep = (n = 800) => new Promise((r) => setTimeout(r, n));
const click = (label) => {
  const m = menu.items.find((x) => x.label.startsWith(label));
  assert(m?.enabled, label);
  m.click();
};
const evalIn = (w, s) => w.webContents.executeJavaScript(s, true);
const text = (w) => evalIn(w, "document.body.innerText");
const dir = path.resolve(process.argv[2] || "dist/app");
require(path.join(dir, "main.js"));
app
  .whenReady()
  .then(async () => {
    await sleep();
    console.log(
      menu.items.map((x) => x.label),
      tray.getBounds(),
    );
    assert(tray.getBounds().width > 0);
    click("Capture Clipboard");
    assert(
      menu.items.find((x) => x.label.startsWith("Compare with Clipboard"))
        .enabled,
    );
    click("Clear Captured Text");
    assert(
      !menu.items.find((x) => x.label.startsWith("Compare with Clipboard"))
        .enabled,
    );
    click("Quick Compare");
    await sleep();
    const quick = BrowserWindow.getAllWindows().find((w) => !w.isResizable());
    assert(quick?.isVisible());
    console.log(await text(quick));
    await evalIn(
      quick,
      "document.querySelectorAll('.cm-content')[0].focus();document.execCommand('insertText',false,'The quick brown fox');document.querySelectorAll('.cm-content')[1].focus();document.execCommand('insertText',false,'The quick red fox')",
    );
    await sleep();

    assert.match(await text(quick), /1 modified/);
    await evalIn(quick, "document.querySelector('#expand').click()");
    await sleep();
    assert(!quick.isVisible());
    assert.match(await text(BrowserWindow.getFocusedWindow()), /brown fox/);
    click("Capture Clipboard");
    clip = "Beta";
    click("Compare with Clipboard");
    await sleep();
    const result = await text(BrowserWindow.getFocusedWindow());
    assert.match(result, /Alpha/);
    assert.match(result, /Beta/);
    assert(
      !menu.items.find((x) => x.label.startsWith("Compare with Clipboard"))
        .enabled,
    );
    click("Compare Two Files");
    await sleep();
    assert.match(await text(BrowserWindow.getFocusedWindow()), /stage.js/);
    assert.equal(
      menu.items.find((x) => x.label === "Recent Comparisons").submenu.items
        .length,
      4,
    );
    assert.deepEqual(err, []);
    console.log("PASS");
    app.quit();
  })
  .catch((e) => {
    console.error(e, err);
    app.exit(1);
  });
