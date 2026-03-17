-- DocFlow Chat with PDF: Supabase (pgvector) schema for LOCAL EMBEDDINGS (384-dim)
-- Use this when USE_LOCAL_EMBEDDINGS=1 (sentence-transformers all-MiniLM-L6-v2).
-- Run in Supabase SQL Editor. If you already ran supabase_schema.sql (1536-dim), create a new project or drop tables first.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS pdf_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filename TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS pdf_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  text TEXT NOT NULL,
  embedding vector(384),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS pdf_chunks_embedding_idx ON pdf_chunks
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX IF NOT EXISTS pdf_chunks_document_id_idx ON pdf_chunks(document_id);

CREATE OR REPLACE FUNCTION match_pdf_chunks(
  query_embedding vector(384),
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
