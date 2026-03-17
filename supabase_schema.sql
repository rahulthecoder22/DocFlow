-- DocFlow Chat with PDF: Supabase (pgvector) schema
-- Run this in Supabase SQL Editor after enabling the pgvector extension.

-- Enable pgvector (if not already)
CREATE EXTENSION IF NOT EXISTS vector;

-- Documents: one row per uploaded PDF
CREATE TABLE IF NOT EXISTS pdf_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  -- Optional: add user_id for multi-tenant / subscription later
  -- user_id UUID REFERENCES auth.users(id),
  metadata JSONB DEFAULT '{}'
);

-- Chunks: text + embedding per segment (for RAG retrieval)
CREATE TABLE IF NOT EXISTS pdf_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  text TEXT NOT NULL,
  embedding vector(1536),  -- OpenAI text-embedding-3-small dimension; use 1024 for voyage
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(document_id, chunk_index)
);

-- Index for fast similarity search
CREATE INDEX IF NOT EXISTS pdf_chunks_embedding_idx ON pdf_chunks
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Optional: index for filtering by document_id (speeds up "get chunks for this doc")
CREATE INDEX IF NOT EXISTS pdf_chunks_document_id_idx ON pdf_chunks(document_id);

-- RPC for semantic search: return top-k chunks by cosine similarity for one document
CREATE OR REPLACE FUNCTION match_pdf_chunks(
  query_embedding vector(1536),
  doc_id UUID,
  match_count INT DEFAULT 5
)
RETURNS TABLE (id UUID, text TEXT, similarity FLOAT)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT pdf_chunks.id, pdf_chunks.text, 1 - (pdf_chunks.embedding <=> query_embedding) AS similarity
  FROM pdf_chunks
  WHERE pdf_chunks.document_id = doc_id
  ORDER BY pdf_chunks.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
