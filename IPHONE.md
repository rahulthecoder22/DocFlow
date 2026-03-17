# Using DocFlow on your iPhone

DocFlow is a **web app**. You don’t install it from the App Store. You run the server on a computer (your Mac or a cloud server) and open it in **Safari** on your iPhone.

---

## Option 1: Same Wi‑Fi (Mac at home)

Use your Mac as the server and open the app on your iPhone over your local network.

### 1. Run the server on your Mac

In Terminal on your Mac:

```bash
cd /path/to/word-pdf-converter
source venv/bin/activate
python app.py
```

Leave this running. You should see something like: `Running on http://127.0.0.1:5001`.

### 2. Find your Mac’s IP address

On your Mac, either:

- **System Settings → Network → Wi‑Fi → Details** and note the **IP address** (e.g. `192.168.1.105`), or  
- In Terminal: `ipconfig getifaddr en0` (often `192.168.x.x`).

### 3. Open DocFlow on your iPhone

1. Make sure your **iPhone is on the same Wi‑Fi** as your Mac.
2. On the iPhone, open **Safari**.
3. In the address bar, type: **`http://YOUR_MAC_IP:5001`**  
   Example: `http://192.168.1.105:5001`
4. The DocFlow UI should load. You can convert files, sign PDFs, etc. (file upload and download work in Safari.)

### 4. Add to Home Screen (like an app)

1. In Safari, tap the **Share** button (square with arrow).
2. Scroll and tap **Add to Home Screen**.
3. Name it “DocFlow” and tap **Add**.

You’ll get a DocFlow icon on your home screen. Tapping it opens the app in Safari (full screen). The server on your Mac must still be running and the iPhone on the same Wi‑Fi.

---

## Option 2: From anywhere (deploy online)

To use DocFlow on your iPhone when you’re **not** on the same Wi‑Fi as your Mac, the app needs to be running on a **server on the internet** (e.g. a cloud host).

You would:

1. Deploy the Flask app to a service like **Railway**, **Render**, **Fly.io**, or **PythonAnywhere** (each has a free or low‑cost tier).
2. Get a public URL (e.g. `https://your-docflow.up.railway.app`).
3. On your iPhone, open that URL in Safari and optionally **Add to Home Screen** as above.

Deployment steps depend on the service (e.g. connect GitHub, set build command to install deps and run `gunicorn` or `flask run`). If you tell me which platform you prefer (e.g. Railway, Render), I can outline exact steps.

---

## Notes for iPhone

- **Safari only**: Use Safari to open DocFlow. Other browsers may have different behavior for file upload/download.
- **Files**: Upload and download work in Safari. Downloaded PDFs go to the Files app or “Downloads” depending on iOS version.
- **Chat with PDF / heavy tools**: If you deploy to a small free server, large PDFs or Chat may be slow or hit memory limits; for heavy use, a bigger plan or running locally (Option 1) is better.
- **LibreOffice**: Word → PDF uses LibreOffice on the **server** (your Mac or the cloud machine). It doesn’t run on the iPhone.

---

## Quick recap

| Goal                         | What to do                                                                 |
|-----------------------------|----------------------------------------------------------------------------|
| Use on iPhone at home       | Run `python app.py` on Mac, open `http://<Mac IP>:5001` in Safari on iPhone. |
| Icon on home screen         | In Safari: Share → Add to Home Screen.                                    |
| Use from anywhere          | Deploy the app to a cloud host and open its URL in Safari on iPhone.      |
