"""
Chat with PDF: extract text, chunk, embed, store in Supabase, and answer via Claude or local LLM (RAG).
Cloud: ANTHROPIC_API_KEY, OPENAI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY.
Local LLM: OLLAMA_BASE_URL (e.g. http://localhost:11434), OLLAMA_MODEL (e.g. llama3.2).
Local embeddings: USE_LOCAL_EMBEDDINGS=1 + run supabase_schema_local.sql (vector 384).
"""
import io
import json
import os
import urllib.request
import urllib.error
from typing import Generator, Optional, Tuple

# PDF text extraction
def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    import fitz
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    text_parts = []
    for page in doc:
        text_parts.append(page.get_text())
    doc.close()
    return "\n\n".join(text_parts).strip()


def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> list[str]:
    """Split text into overlapping chunks (no langchain dependency)."""
    if not text or not text.strip():
        return []
    chunks = []
    start = 0
    text = text.replace("\r\n", "\n")
    while start < len(text):
        end = start + chunk_size
        if end >= len(text):
            chunks.append(text[start:].strip())
            break
        # Prefer breaking at paragraph or sentence
        segment = text[start:end]
        for sep in ["\n\n", "\n", ". ", " "]:
            last = segment.rfind(sep)
            if last > chunk_size // 2:
                end = start + last + len(sep)
                break
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        start = end - overlap
        if start < 0:
            start = end
    return chunks


def get_embeddings_openai(texts: list[str], model: str = "text-embedding-3-small") -> list[list[float]]:
    from openai import OpenAI
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
    resp = client.embeddings.create(input=texts, model=model)
    return [d.embedding for d in resp.data]


def get_embeddings_local(texts: list[str]) -> list[list[float]]:
    """Local embeddings via sentence-transformers (384 dim). Requires USE_LOCAL_EMBEDDINGS=1 and supabase_schema_local.sql."""
    from sentence_transformers import SentenceTransformer
    model_name = os.environ.get("LOCAL_EMBEDDING_MODEL", "all-MiniLM-L6-v2")
    model = SentenceTransformer(model_name)
    return model.encode(texts, convert_to_numpy=True).tolist()


def get_embeddings(texts: list[str]) -> list[list[float]]:
    """Use OpenAI or local embeddings depending on USE_LOCAL_EMBEDDINGS."""
    if os.environ.get("USE_LOCAL_EMBEDDINGS", "").strip().lower() in ("1", "true", "yes"):
        return get_embeddings_local(texts)
    return get_embeddings_openai(texts)


def store_pdf_in_supabase(pdf_bytes: bytes, filename: str) -> Tuple[Optional[str], Optional[str]]:
    """
    Extract text, chunk, embed, store in Supabase.
    Returns (document_id, None) on success, (None, error_message) on failure.
    """
    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not supabase_url or not supabase_key:
        return None, "Set SUPABASE_URL and SUPABASE_SERVICE_KEY in .env and restart the app."

    try:
        from supabase import create_client
        sb = create_client(supabase_url, supabase_key)
    except Exception as e:
        return None, f"Supabase connection failed. Use the service_role key (JWT) from Supabase → Settings → API. Details: {e!s}"

    text = extract_text_from_pdf(pdf_bytes)
    if not text:
        return None, "This PDF has no extractable text (e.g. scanned image). Use a PDF with selectable text or run OCR first."

    chunks = chunk_text(text)
    if not chunks:
        return None, "Could not split PDF text into chunks."

    try:
        all_embeddings = []
        batch_size = 50 if not os.environ.get("USE_LOCAL_EMBEDDINGS") else 100
        for i in range(0, len(chunks), batch_size):
            batch = chunks[i : i + batch_size]
            all_embeddings.extend(get_embeddings(batch))
    except Exception as e:
        return None, f"Embeddings failed. Details: {e!s}"

    try:
        doc_row = sb.table("pdf_documents").insert({
            "filename": filename,
            "metadata": {},
        }).execute()
    except Exception as e:
        return None, f"Supabase insert failed. Ensure you ran supabase_schema.sql. Details: {e!s}"

    if not doc_row.data or len(doc_row.data) == 0:
        return None, "Supabase could not create the document row."

    doc_id = doc_row.data[0]["id"]

    try:
        rows = [
            {"document_id": doc_id, "chunk_index": i, "text": c, "embedding": emb}
            for i, (c, emb) in enumerate(zip(chunks, all_embeddings))
        ]
        # Insert in batches to avoid Supabase statement timeout
        batch_size = 15
        for i in range(0, len(rows), batch_size):
            batch = rows[i : i + batch_size]
            sb.table("pdf_chunks").insert(batch).execute()
    except Exception as e:
        return None, f"Supabase chunks insert failed (pgvector?). Details: {e!s}"

    return str(doc_id), None


def store_pdf_in_supabase_streaming(
    pdf_bytes: bytes, filename: str
) -> Generator[dict, None, None]:
    """
    Same as store_pdf_in_supabase but yields progress events: stage, done, total, then done/error.
    """
    yield {"stage": "extracting"}

    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not supabase_url or not supabase_key:
        yield {"stage": "error", "error": "Set SUPABASE_URL and SUPABASE_SERVICE_KEY in .env and restart the app."}
        return

    try:
        from supabase import create_client
        sb = create_client(supabase_url, supabase_key)
    except Exception as e:
        yield {"stage": "error", "error": f"Supabase connection failed. Details: {e!s}"}
        return

    text = extract_text_from_pdf(pdf_bytes)
    if not text:
        yield {"stage": "error", "error": "This PDF has no extractable text. Use a PDF with selectable text or run OCR first."}
        return

    yield {"stage": "chunking"}
    chunks = chunk_text(text)
    if not chunks:
        yield {"stage": "error", "error": "Could not split PDF text into chunks."}
        return

    n = len(chunks)
    yield {"stage": "chunking", "total": n}

    yield {"stage": "embedding", "done": 0, "total": n}
    try:
        all_embeddings = []
        batch_size = 50 if not os.environ.get("USE_LOCAL_EMBEDDINGS") else 100
        for i in range(0, len(chunks), batch_size):
            batch = chunks[i : i + batch_size]
            all_embeddings.extend(get_embeddings(batch))
            yield {"stage": "embedding", "done": min(i + len(batch), n), "total": n}
    except Exception as e:
        yield {"stage": "error", "error": f"Embeddings failed. Details: {e!s}"}
        return

    try:
        doc_row = sb.table("pdf_documents").insert({
            "filename": filename,
            "metadata": {},
        }).execute()
    except Exception as e:
        yield {"stage": "error", "error": f"Supabase insert failed. Details: {e!s}"}
        return

    if not doc_row.data or len(doc_row.data) == 0:
        yield {"stage": "error", "error": "Supabase could not create the document row."}
        return

    doc_id = doc_row.data[0]["id"]
    rows = [
        {"document_id": doc_id, "chunk_index": i, "text": c, "embedding": emb}
        for i, (c, emb) in enumerate(zip(chunks, all_embeddings))
    ]

    yield {"stage": "storing", "done": 0, "total": n}
    try:
        batch_size = 15
        for i in range(0, len(rows), batch_size):
            batch = rows[i : i + batch_size]
            sb.table("pdf_chunks").insert(batch).execute()
            yield {"stage": "storing", "done": min(i + len(batch), n), "total": n}
    except Exception as e:
        yield {"stage": "error", "error": f"Supabase chunks insert failed. Details: {e!s}"}
        return

    yield {"stage": "done", "document_id": str(doc_id)}


def search_chunks_supabase(document_id: str, query_embedding: list[float], limit: int = 5) -> list[str]:
    """Return top-k chunk texts by similarity, plus the first 2 chunks (document intro) when helpful."""
    supabase_url = os.environ.get("SUPABASE_URL")
    supabase_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not supabase_url or not supabase_key:
        return []
    try:
        from supabase import create_client
        sb = create_client(supabase_url, supabase_key)
    except Exception:
        return []

    # Semantic search: top-k by similarity
    by_similarity: list[str] = []
    try:
        rpc = sb.rpc(
            "match_pdf_chunks",
            {"query_embedding": query_embedding, "doc_id": document_id, "match_count": limit},
        ).execute()
        if getattr(rpc, "data", None):
            by_similarity = [row.get("text", "") for row in rpc.data if row.get("text")]
    except Exception:
        pass

    # Also get first 2 chunks (intro/overview) so "what is this about?" has context
    intro: list[str] = []
    try:
        rows = sb.table("pdf_chunks").select("text").eq("document_id", document_id).order("chunk_index").limit(2).execute()
        if rows.data:
            intro = [r["text"] for r in rows.data if r.get("text")]
    except Exception:
        pass

    # Prepend intro (document start) when not already in semantic results, then add semantic chunks
    seen = {t for t in by_similarity if t}
    out = [t for t in intro if t and t not in seen]
    out.extend(t for t in by_similarity if t)
    return out if out else intro


def _chat_ollama(user_prompt: str) -> Tuple[Optional[str], Optional[str]]:
    """Call local Ollama API. Returns (reply, None) or (None, error)."""
    base = (os.environ.get("OLLAMA_BASE_URL") or "http://localhost:11434").rstrip("/")
    model = os.environ.get("OLLAMA_MODEL") or "llama3.2"
    url = f"{base}/api/chat"
    body = json.dumps({"model": model, "messages": [{"role": "user", "content": user_prompt}], "stream": False}).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read().decode())
        msg = data.get("message") or {}
        content = (msg.get("content") or "").strip()
        if content:
            return content, None
        return None, "Ollama returned no content."
    except urllib.error.HTTPError as e:
        try:
            err_body = e.read().decode()
            err_data = json.loads(err_body)
            err_msg = err_data.get("error", {}).get("message", err_body) if isinstance(err_data.get("error"), dict) else err_body
        except Exception:
            err_msg = e.read().decode() or str(e)
        return None, f"Ollama error: {err_msg}"
    except Exception as e:
        err = f"{e!s}"
        if "refused" in err.lower() or "connection" in err.lower():
            err = "Cannot reach Ollama. Is it running? Start the Ollama app and run: ollama run " + (os.environ.get("OLLAMA_MODEL") or "llama3.2")
        return None, f"Ollama: {err}"


def chat_with_pdf(document_id: str, user_question: str, context_chunks: list[str]) -> Tuple[Optional[str], Optional[str]]:
    """Build context from chunks and call LLM (Ollama if OLLAMA_BASE_URL set, else Claude). Returns (reply, None) or (None, error)."""
    # Ensure .env is loaded (in case Flask reloader or cwd didn't have it)
    try:
        from pathlib import Path
        from dotenv import load_dotenv
        load_dotenv(Path(__file__).resolve().parent / ".env")
    except Exception:
        pass

    context_text = "\n\n---\n\n".join(context_chunks) if context_chunks else "(No relevant sections found.)"
    system = """You are a PDF assistant. Use ONLY the following context from the user's document to answer the question.

Rules:
- Synthesize an answer from the context even if it looks fragmented (code, section titles, examples). Infer the main topic, subject, or theme from what is present.
- For questions like "what is this about?" or "what does this file talk about?", give a short summary of the document's subject based on the excerpts (e.g. "This document appears to be about X, covering topics such as Y and Z").
- If the context clearly does not contain anything relevant, say so. Otherwise answer helpfully and concisely."""
    user_prompt = f"Context from the document:\n\n{context_text}\n\nQuestion: {user_question}"

    ollama_url = (os.environ.get("OLLAMA_BASE_URL") or "").strip()
    if ollama_url:
        return _chat_ollama(f"{system}\n\n{user_prompt}")

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        return None, "Set OLLAMA_BASE_URL (e.g. http://localhost:11434) for a free local LLM, or set ANTHROPIC_API_KEY for Claude."
    try:
        from anthropic import Anthropic
        client = Anthropic(api_key=api_key)
        msg = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=1024,
            system=system,
            messages=[{"role": "user", "content": user_prompt}],
        )
        if msg.content and len(msg.content) > 0:
            return msg.content[0].text, None
    except Exception as e:
        return None, str(e)
    return None, "Claude returned no content."
