# Publishing DocFlow for free (use from any computer)

Host DocFlow online for **free** so anyone can use it — no need to run it on your machine.

---

## Deploy in ~5 minutes (Render, free)

1. **Push to GitHub**  
   - Create a new repo at [github.com/new](https://github.com/new) (e.g. `docflow`).  
   - In your project folder, run:
     ```bash
     git init
     git add .
     git commit -m "Initial commit"
     git branch -M main
     git remote add origin https://github.com/YOUR_USERNAME/docflow.git
     git push -u origin main
     ```
   - Don’t commit `.env` (it’s in `.gitignore`). Secrets go in Render instead.

2. **Deploy on Render**  
   - Go to [render.com](https://render.com) and sign up (free).  
   - Click **New +** → **Web Service**.  
   - **Connect** your GitHub account and select the `docflow` repo.  
   - Render will use `render.yaml` in the repo: **Build** = `pip install -r requirements.txt`, **Start** = `gunicorn app:app`.  
   - Click **Create Web Service**.

3. **Get your link**  
   - After the first deploy finishes, Render gives you a URL like `https://docflow.onrender.com`.  
   - Share that link; anyone can use DocFlow from any device. You don’t need to run the app locally.

**Optional (Chat with PDF):** In Render → your service → **Environment**, add:
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
- `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`  
If you don’t set these, the rest of the app works; only “Chat with PDF” is disabled.

**Free tier note:** The app sleeps after ~15 minutes of no traffic. The first visit after that may take 30–60 seconds to wake up.

---

## Best free options

| Service    | Free tier | Best for              | Word→PDF on server |
|-----------|-----------|------------------------|---------------------|
| **Render** | Yes (sleeps ~15 min idle) | Easiest, connect GitHub | ❌ No LibreOffice by default* |
| **Railway** | $5 free credit/month | Simple, good docs | ❌ Same* |
| **Fly.io** | Free allowance | Always-on possible | ✅ Use Docker + LibreOffice |

\* PDF→Word, merge, split, compress, sign, and images→PDF work. **Word→PDF** needs LibreOffice on the server; use a **Docker** deploy (e.g. on Fly.io or Render with a Dockerfile) if you need that.

---

## Option 1: Render (easiest, no Docker)

1. **Put your code on GitHub**  
   Create a repo and push your `word-pdf-converter` project (omit `.env` and `venv`).

2. **Sign up**  
   Go to [render.com](https://render.com) and sign up (free).

3. **New Web Service**  
   - **Connect** your GitHub repo.  
   - **Build command:**  
     `pip install -r requirements.txt`  
   - **Start command:**  
     `gunicorn app:app`  

4. **Add gunicorn**  
   In your repo, add to `requirements.txt`:  
   `gunicorn>=21.0.0`

5. **Environment variables (optional)**  
   In Render dashboard → **Environment**:  
   - `FLASK_DEBUG` = `false`  
   - For **Chat with PDF**: add your `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` (or leave blank; Chat will be disabled).

6. **Deploy**  
   Click **Create Web Service**. Render builds and runs the app and gives you a URL like `https://your-app-name.onrender.com`.

**Note:** The free tier **spins down** after ~15 minutes of no traffic; the first visit after that can take 30–60 seconds to wake up. Word→PDF will not work unless you use a Docker image that includes LibreOffice.

---

## Option 2: Railway (simple, free credit)

1. **Code on GitHub** (same as above).

2. **Sign up** at [railway.app](https://railway.app).

3. **New Project** → **Deploy from GitHub** → choose your repo.

4. **Settings:**  
   - **Build:** `pip install -r requirements.txt` (or leave auto-detected).  
   - **Start:** `gunicorn app:app` (or `python app.py` for quick test).  
   - Set **Root Directory** if the app is in a subfolder.

5. **Variables**  
   Add `PORT` (Railway sets this automatically). Add your Supabase/OpenAI/Anthropic keys if you want Chat with PDF.

6. **Deploy**  
   Railway assigns a URL like `https://your-app.up.railway.app`.

Use **gunicorn** in production: add `gunicorn>=21.0.0` to `requirements.txt` and start with:

```bash
gunicorn --bind 0.0.0.0:$PORT app:app
```

Railway often sets `PORT` for you.

---

## Option 3: Fly.io (Word→PDF with Docker)

To support **Word→PDF** on the server, use a Docker image that includes LibreOffice.

1. **Dockerfile** (in your project root):

```dockerfile
FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    libreoffice-writer libreoffice-common \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt gunicorn
COPY . .

ENV PORT=8080
EXPOSE 8080
CMD gunicorn --bind 0.0.0.0:$PORT app:app
```

2. **Install Fly CLI**: [fly.io/docs/hands-on/install-flyctl](https://fly.io/docs/hands-on/install-flyctl/)

3. **Deploy:**
   ```bash
   fly launch
   fly deploy
   ```

4. **Secrets (env):**  
   `fly secrets set SUPABASE_URL=... SUPABASE_SERVICE_KEY=...` (and others as needed).

You get a URL like `https://your-app.fly.dev`. Free allowance is limited but enough for light use.

---

## Checklist before publishing

- [ ] **Don’t commit `.env`** – use the host’s “Environment” or “Secrets” for keys.
- [ ] **Add `gunicorn`** to `requirements.txt` for production (Render/Railway).
- [ ] **App already uses `PORT`** – the code reads `PORT` from the environment.
- [ ] **Chat with PDF** – optional; add Supabase + OpenAI or Anthropic keys if you want it.
- [ ] **Word→PDF** – only works on a server that has LibreOffice (e.g. Fly.io with the Dockerfile above).

---

## Quick start (Render, no Word→PDF)

1. Add to `requirements.txt`: `gunicorn>=21.0.0`
2. Push the project to GitHub (no `.env`, no `venv`).
3. On Render: New Web Service → connect repo → Build: `pip install -r requirements.txt`, Start: `gunicorn app:app`.
4. Deploy. Share the generated URL; anyone can use Convert (except Word→PDF), Sign PDF, and optionally Chat with PDF if you set the keys.
