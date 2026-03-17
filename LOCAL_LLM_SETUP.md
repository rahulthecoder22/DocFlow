# Chat with PDF – Free local LLM (no Claude/OpenAI billing)

You can run Chat with PDF **without paying** for Claude or OpenAI by using a local LLM (Ollama) and optionally local embeddings.

## 1. Local LLM for answers (Ollama)

This replaces **Claude** so you don’t need an Anthropic API key or credits.

1. **Install Ollama** from [ollama.com](https://ollama.com) and start it.
2. **Pull a model** (in a terminal):
   ```bash
   ollama run llama3.2
   ```
   Or: `ollama run mistral`, `ollama run phi3`, etc. Keep the model running or start it when you use the app.
3. **Configure the app** – in `.env` add:
   ```bash
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_MODEL=llama3.2
   ```
   You can **remove or leave** `ANTHROPIC_API_KEY`; if `OLLAMA_BASE_URL` is set, the app uses Ollama for chat.
4. Restart the Flask app and use Chat with PDF. Questions are answered by your local model.

## 2. Optional: local embeddings (no OpenAI)

To avoid using **OpenAI** for embeddings (and any cost there), you can use a local embedding model.

1. **Install the package** (one-time):
   ```bash
   pip install sentence-transformers
   ```
2. **Use the local Supabase schema** (384-dim vectors):
   - In Supabase → **SQL Editor**, run the contents of **`supabase_schema_local.sql`** (not `supabase_schema.sql`).
   - If you already ran the default schema (1536-dim), use a new Supabase project or drop the existing `pdf_documents` / `pdf_chunks` tables and run `supabase_schema_local.sql`.
3. **Configure the app** – in `.env` add:
   ```bash
   USE_LOCAL_EMBEDDINGS=1
   ```
   You can remove or leave `OPENAI_API_KEY`; with `USE_LOCAL_EMBEDDINGS=1`, the app uses the local embedding model (e.g. `all-MiniLM-L6-v2`).
4. Restart the app. New PDF uploads will use local embeddings. Existing documents in the DB were embedded with OpenAI; re-upload them if you want them under the local model.

## Fully free setup (no API keys)

- **Supabase**: free tier is enough (you still need `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`).
- **Chat**: set `OLLAMA_BASE_URL` (and optionally `OLLAMA_MODEL`).
- **Embeddings**: set `USE_LOCAL_EMBEDDINGS=1`, run `supabase_schema_local.sql`, and install `sentence-transformers`.

No Claude or OpenAI keys or billing required.
