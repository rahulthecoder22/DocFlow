# Chat with PDF – Setup

This feature uses **RAG (Retrieval-Augmented Generation)** with **Claude** and a **vector store** so users can ask questions about uploaded PDFs.

## 1. Environment variables

Create a `.env` file in the project root (or set these in your shell):

```bash
# Required for Chat with PDF
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...          # Used for embeddings (text-embedding-3-small)
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ...   # Service role key (not anon) for server-side inserts

# Optional: max PDF size for chat upload (MB). Default 50. Set higher only if Flask MAX_CONTENT_LENGTH is increased.
CHAT_PDF_MAX_SIZE_MB=50
```

- **ANTHROPIC_API_KEY:** From [Anthropic Console](https://console.anthropic.com/).
- **OPENAI_API_KEY:** From [OpenAI](https://platform.openai.com/) (used only for embedding the PDF chunks and the user question).
- **SUPABASE_URL** and **SUPABASE_SERVICE_KEY:** From your [Supabase](https://supabase.com) project → Settings → API.

## 2. Supabase database

1. In Supabase, go to **SQL Editor**.
2. Run the contents of **`supabase_schema.sql`** in this repo (creates `pdf_documents`, `pdf_chunks` with pgvector, and the `match_pdf_chunks` RPC).

If you use a different embedding dimension (e.g. Voyage), change the `vector(1536)` definition and the RPC accordingly.

## 3. Install dependencies

```bash
pip install -r requirements.txt
```

New deps: `anthropic`, `openai`, `supabase`.

## 4. Load `.env` in Flask (optional)

If you use a `.env` file, load it before starting the app, e.g.:

```bash
pip install python-dotenv
```

In `app.py` at the top (after imports):

```python
from dotenv import load_dotenv
load_dotenv()
```

## 5. Run the app

```bash
python app.py
```

Open the **Chat with PDF** tab, upload a PDF (max 5 MB on free tier), wait for “Ready”, then ask questions.

## Flow

1. **Upload:** PDF is sent to `/api/chat-pdf/upload`. Text is extracted (PyMuPDF), chunked, embedded (OpenAI), and stored in Supabase.
2. **Chat:** Each message is sent to `/api/chat-pdf/message`. The question is embedded, relevant chunks are fetched via `match_pdf_chunks`, and Claude is called with that context to produce the reply.

## Subscription tiers (optional)

You can enforce limits in the backend:

- **Free:** e.g. 5 MB max PDF, 10 questions/month (track in DB or session).
- **Pro:** e.g. 100 MB, unlimited questions, permanent storage.

The current code uses a **50 MB** default limit (configurable via `CHAT_PDF_MAX_SIZE_MB`). Add your own usage tracking and tier checks as needed.
