# Text Compare 0.2.0

Compare two UTF-8 files or pasted texts locally. Type directly in either pane, drag in a file, or click Open. Files can have different extensions. Copy an edited pane before closing the window. Edits stay in memory and original files are never overwritten.

Side by side is editable. Unified is a read-only review. Changes only hides matching sections. The overview at the right jumps to the nearest change. Counts pair removed and added lines within each contiguous change as modifications. Navigation moves by contiguous change. Ignore whitespace ignores whitespace within each line. Line endings are normalized to LF.

File imports accept up to 16 MiB each. Very large comparisons may hit a time or edit limit. Unified switches to Changes only above 40,000 combined lines. Very long or extensively changed lines use line highlighting only.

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
