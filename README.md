# Text Compare 0.3.0

Compare two UTF-8 files or pasted texts locally.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/compare-dark.png">
  <img src="docs/images/compare-light.png" width="1100" alt="Text Compare highlights one added line, one removed line and four modified lines across two JSON files.">
</picture>

Type directly in either pane, drag in a file, or click Open. Files can have different extensions. Copy an edited pane before closing the window. Edits stay in memory and original files are never overwritten.

Side by side is editable. Unified is a read-only review. Changes only hides matching sections. The overview at the right jumps to the nearest change. Counts pair removed and added lines within each contiguous change as modifications. Navigation moves by contiguous change. Ignore whitespace ignores whitespace within each line. Line endings are normalized to LF.

File imports accept up to 16 MiB each. Very large comparisons may hit a time or edit limit. Unified switches to Changes only above 40,000 combined lines. Very long or extensively changed lines use line highlighting only.

## macOS menu bar

Press **Option Shift D** to compare two snippets in Quick Compare. Choose **Open Full** to continue in the full editor.

<img src="docs/images/quick-compare.png" width="640" alt="Quick Compare highlights a new meeting point, a later departure time and a reminder to pack a raincoat.">

The Dock and menu bar stay available when you close the last window. Quit with Command Q. Launch at Login is optional. Recent Comparisons lists up to eight open windows, most recently focused first. Closing a window discards its contents.

| Global shortcut | Action |
| --- | --- |
| Option Shift D | Toggle Quick Compare |
| Option Shift 1 | Capture clipboard text as the original |
| Option Shift 2 | Compare the current clipboard against the capture in a new window |
| Option Shift F | Choose two files together or one at a time |

Use Global Shortcuts in the menu bar to change the modifier pair or turn shortcuts off. Unavailable shortcuts are labeled. Command N opens a fresh comparison inside the app.

The arrows indicate readiness, a clipboard indicates a pending capture, and a check or unequal sign reflects the comparison result. Clipboard reads happen only on request. The pending capture is released after use, replacement, clearing or quitting. A comparison window keeps its own copy. Quick Compare keeps its contents when hidden with Escape or a click outside. It compares exactly, while the full editor applies your saved filters. Open Full copies both panes into a new window.

## Shortcuts

Use Ctrl in place of Command on Windows.

| Keys | Action |
| --- | --- |
| Command O / Command Shift O | Open original / modified |
| F7 / Shift F7 | Next / previous change |
| Command Shift S | Swap panes |
| Command Shift D | Toggle changes only |
| Command 1 / Command 2 | Side by side / unified |
| Command Z | Undo in focused editor |

## Development

Use Node.js 24 or newer. Run npm ci, npm test and npm start. The startup and packaging scripts bundle the renderer and comparison worker with esbuild.

Run npm run build:mac on macOS or npm run build:win64 for Windows. Builds go to out/. Distribution signing is separate.
