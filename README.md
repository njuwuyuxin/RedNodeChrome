# RedNoteChrome

Chrome extension for opening Xiaohongshu in a distraction-style mini window.

## 1. Install dependencies

```powershell
npm.cmd install
```

## 2. Build

```powershell
npm.cmd run build
```

The output is generated in `dist/`.

## 3. Load extension in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select `E:\GitRepositories\RedNoteChrome\dist`.

## 4. How it works

- Click the extension icon to open (or focus) a dedicated Xiaohongshu mini window.
- The mini window opens with a default `9:16` style size and can be resized manually.
- Window position and size are remembered automatically.
- Login state is shared with your normal Chrome tabs under the same profile.

## 5. Boss key shortcuts

- `Ctrl+Shift+X` (`Command+Shift+X` on macOS): minimize/restore mini window.
- `Ctrl+Shift+Z` (`Command+Shift+L` on macOS): close mini window.
- You can change shortcuts in `chrome://extensions/shortcuts`.

## 6. Development mode (watch build)

```powershell
npm.cmd run dev
```

After source updates, click **Reload** on the extension card in Chrome.

## 7. Create release zip

```powershell
npm.cmd run release:zip
```

This command validates versions, runs typecheck/build, and generates:

`release/rednotechrome-v<version>.zip`
