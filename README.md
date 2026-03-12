# RedNoteChrome

Chrome extension starter based on Manifest V3 + TypeScript + Vite.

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

## 4. Development mode (watch build)

```powershell
npm.cmd run dev
```

After source updates, click **Reload** on the extension card in Chrome.

