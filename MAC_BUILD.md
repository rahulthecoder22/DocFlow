# Building DocFlow as a macOS app

DocFlow can run as a **native macOS app** (a `.app` bundle) using the same Flask backend and web UI, shown in a native window.

## Quick start (run without building)

Use the desktop launcher to open DocFlow in a native window without creating a `.app`:

```bash
# Install macOS desktop dependencies
pip install -r requirements-mac.txt

# Run (Flask starts in background, native window opens)
python desktop.py
```

## Build the .app bundle

1. **Install build dependencies**

   ```bash
   pip install -r requirements-mac.txt
   ```

2. **Build the app (alias mode — recommended)**

   ```bash
   python setup.py py2app
   ```

   The build uses **alias mode** by default. That creates a small `dist/DocFlow.app` that runs DocFlow using your current Python and installed packages (your venv), instead of copying every dependency into the bundle. This avoids a known `RecursionError` when py2app traces heavy packages like `sentence_transformers`.

   You can move `DocFlow.app` to **Applications**. When you double‑click it, it uses the **same Python (and venv) you used to build**. So keep that environment in place (e.g. don’t delete the project folder if you built from its venv).

3. **First run**

   - Double‑click **DocFlow.app** (or run from Terminal: `open dist/DocFlow.app`).
   - The app window opens and loads the DocFlow UI. No browser needed.

## Requirements

- **macOS** (Intel or Apple Silicon)
- **Python 3.10+** with the project’s dependencies (see `requirements.txt` and `requirements-mac.txt`)
- **LibreOffice** (optional but recommended for Word → PDF): install from [libreoffice.org](https://www.libreoffice.org/) or `brew install --cask libreoffice`

## Configuration (.env)

When running the built app, DocFlow looks for a `.env` file in the **current working directory**. To use a fixed config:

- Put `.env` in the same folder as **DocFlow.app**, or  
- Run the app from Terminal so the working directory is one that contains `.env`:

  ```bash
  cd /path/to/folder/with/.env
  open /Applications/DocFlow.app
  ```

You can also copy `.env` into the app bundle (for advanced use only):

```bash
cp .env dist/DocFlow.app/Contents/Resources/
```

(Then the app would need to be coded to load `.env` from that path; currently it uses the project directory or cwd.)

## Custom app icon (optional)

1. Create or export a 1024×1024 PNG.
2. Use macOS **Script Editor** or an icon tool to generate an `.icns` file.
3. In `setup.py`, set `"iconfile": "path/to/YourIcon.icns"` in the `OPTIONS` dict.
4. Run `python setup.py py2app` again.

## Troubleshooting

- **“App can’t be opened”**: Right‑click the app → **Open** (first time only) to bypass Gatekeeper, or allow it in **System Settings → Privacy & Security**.
- **Blank or broken window**: Ensure all `static/` files (HTML, JS, CSS) are present in the project when you run `py2app`; they are bundled automatically.
- **Missing LibreOffice**: Word → PDF needs LibreOffice installed; other tools (PDF → Word, merge, split, etc.) work without it.
