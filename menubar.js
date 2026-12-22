const {
  app,
  Menu,
  Tray,
  nativeImage,
  globalShortcut,
  screen,
  clipboard,
  dialog,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path");

// Draw template icons at Retina resolution. Coordinates are in menu-bar points.
function symbol(status) {
  const strokes = {
    ready: [
      [2, 6, 16, 6],
      [12, 2, 16, 6],
      [12, 10, 16, 6],
      [16, 13, 2, 13],
      [6, 9, 2, 13],
      [6, 17, 2, 13],
    ],
    captured: [
      [6, 2, 12, 2],
      [6, 2, 6, 5],
      [12, 2, 12, 5],
      [6, 5, 12, 5],
      [3, 4, 6, 4],
      [12, 4, 15, 4],
      [3, 4, 3, 16],
      [3, 16, 9, 16],
      [15, 4, 15, 9],
      [14, 14, 14, 14, 2.6],
    ],
    same: [
      [2, 9, 7, 14],
      [7, 14, 16, 4],
    ],
    different: [
      [2, 6, 16, 6],
      [2, 12, 16, 12],
      [13, 2, 5, 16],
    ],
  };
  const pixels = Buffer.alloc(36 * 36 * 4);
  for (let i = 0; i < 36 * 36; i++) {
    const x = ((i % 36) + 0.5) / 2,
      y = (Math.floor(i / 36) + 0.5) / 2;
    for (const [a, b, c, d, r = 0.86] of strokes[status]) {
      const dx = c - a,
        dy = d - b;
      const t = Math.max(
        0,
        Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
      );
      const alpha = Math.max(
        0,
        Math.min(1, 0.5 + 2 * (r - Math.hypot(x - a - t * dx, y - b - t * dy))),
      );
      pixels[i * 4 + 3] = Math.max(pixels[i * 4 + 3], Math.round(255 * alpha));
    }
  }
  const icon = nativeImage.createFromBitmap(pixels, {
    width: 36,
    height: 36,
    scaleFactor: 2,
  });
  icon.setTemplateImage(true);
  return icon;
}
function position(anchor, area, size) {
  const x = Math.round(anchor.x + (anchor.width - size.width) / 2);
  return [
    Math.max(area.x, Math.min(x, area.x + area.width - size.width)),
    Math.max(area.y, anchor.y + anchor.height) + 5,
  ];
}
const shortcuts = ["D", "1", "2", "F"];
const presets = ["Alt+Shift", "Command+Alt", "Control+Shift", "Off"];
const labels = [
  "Quick Compare",
  "Capture Clipboard as Original",
  "Compare with Clipboard",
  "Compare Two Files…",
];
function startBar({ open, createQuick, show, recent, files }) {
  const icons = Object.fromEntries(
    ["ready", "captured", "different", "same"].map((key) => [key, symbol(key)]),
  );
  const tray = new Tray(icons.ready);
  const settings = path.join(app.getPath("userData"), "shortcuts.json");
  let preset = presets[0],
    quick,
    captured = null,
    state = "ready",
    registered = [];
  try {
    const saved = JSON.parse(fs.readFileSync(settings, "utf8"));
    if (presets.includes(saved)) preset = saved;
  } catch {}
  function update() {
    const status = captured !== null ? "captured" : state;
    tray.setImage(icons[status]);
    tray.setToolTip(
      "Text Compare — " +
        {
          ready: "Ready",
          captured: "Original captured",
          same: "Match",
          different: "Differences found",
        }[status],
    );
  }
  function toggle() {
    if (quick?.isVisible()) {
      quick.hide();
      return;
    }
    if (!quick) quick = createQuick();
    const rect = tray.getBounds(),
      area = screen.getDisplayMatching(rect).workArea;
    quick.setPosition(...position(rect, area, quick.getBounds()));
    quick.show();
    quick.focus();
  }
  function warn(message) {
    return dialog.showMessageBox({
      type: "info",
      title: "Text Compare",
      message,
    });
  }
  function read() {
    const s = clipboard.readText();
    if (!s || Buffer.byteLength(s) > 16 * 1024 * 1024) {
      warn("Copy some text up to 16 MiB first.");
      return null;
    }
    return s;
  }
  function capture() {
    const s = read();
    if (s === null) return;
    captured = s;
    refresh();
  }
  function compare() {
    if (captured === null) return warn("Capture the original text first.");
    const s = read();
    if (s === null) return;
    const original = captured;
    captured = null;
    state = "ready";
    refresh();
    open([
      { name: "Original clipboard", text: original },
      { name: "Current clipboard", text: s },
    ]);
  }
  const actions = [toggle, capture, compare, files];
  // A key event delivered directly to a focused editor can bypass the OS hotkey.
  // Use physical key codes since Option changes the character on macOS.
  function handleKey(event, input) {
    if (preset === "Off" || input.type !== "keyDown") return;
    const required = preset.split("+");
    if (
      input.alt !== required.includes("Alt") ||
      input.shift !== required.includes("Shift") ||
      input.meta !== required.includes("Command") ||
      input.control !== required.includes("Control")
    )
      return;
    const index = ["KeyD", "Digit1", "Digit2", "KeyF"].indexOf(input.code);
    if (index < 0 || !registered[index]) return;
    event.preventDefault();
    if (!input.isAutoRepeat) actions[index]();
  }
  function configure(value) {
    globalShortcut.unregisterAll();
    preset = value;
    registered = shortcuts.map((key, i) => {
      if (value === "Off") return false;
      try {
        return globalShortcut.register(value + "+" + key, actions[i]);
      } catch {
        return false;
      }
    });
  }
  function select(value) {
    configure(value);
    try {
      fs.writeFileSync(settings, JSON.stringify(value));
    } catch {
      warn("Could not save shortcuts. The change applies to this session.");
    }
    refresh();
  }
  const sep = { type: "separator" };
  function refresh() {
    update();
    const current = recent();
    function item(i) {
      const hint =
        preset === "Off"
          ? ""
          : registered[i]
            ? "     " +
              {
                "Alt+Shift": "⌥⇧",
                "Command+Alt": "⌘⌥",
                "Control+Shift": "⌃⇧",
              }[preset] +
              shortcuts[i]
            : "   (shortcut unavailable)";
      return {
        label: labels[i] + hint,
        click: actions[i],
        enabled: i !== 2 || captured !== null,
      };
    }
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open Text Compare", click: show },
        item(0),
        { label: "New Comparison", click: () => open() },
        item(3),
        sep,
        item(1),
        item(2),
        {
          label: "Clear Captured Text",
          enabled: captured !== null,
          click: () => {
            captured = null;
            refresh();
          },
        },
        sep,
        {
          label: "Recent Comparisons",
          enabled: !!current.length,
          submenu: current,
        },
        {
          label: "Global Shortcuts",
          submenu: presets.map((value) => ({
            label: value.replace("Alt", "Option").replace("+", " + "),
            type: "radio",
            checked: preset === value,
            click: () => select(value),
          })),
        },
        {
          label: "Launch at Login",
          type: "checkbox",
          enabled: app.isPackaged,
          checked: app.isPackaged && app.getLoginItemSettings().openAtLogin,
          click: (item) => {
            app.setLoginItemSettings({ openAtLogin: item.checked });
            refresh();
          },
        },
        sep,
        { label: "Quit Text Compare", click: () => app.quit() },
      ]),
    );
  }
  configure(preset);
  refresh();
  app.on("will-quit", () => {
    globalShortcut.unregisterAll();
    captured = null;
    tray.destroy();
  });
  return {
    refresh,
    handleKey,
    toggle,
    status(value) {
      if (Object.hasOwn(icons, value) && value !== "captured") {
        state = value;
        update();
      }
    },
  };
}
module.exports = { startBar, position, symbol };
