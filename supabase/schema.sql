-- E2M AI Sales Assistant — Supabase + pgvector Hybrid Search Schema
create extension if not exists vector with schema extensions;

create table if not exists public.e2m_pages (
  id bigserial primary key,
  url text unique not null,
  slug text not null,
  title text not null,
  category text not null,
  content text not null,
  crawled_at timestamptz default now()
);

create table if not exists public.e2m_chunks (
  id bigserial primary key,
  page_id bigint not null references public.e2m_pages(id) on delete cascade,
  url text not null,
  title text not null,
  category text not null,
  heading text not null default '',
  content text not null,
  token_count int not null default 0,
  embedding vector(768),
  tsv tsvector generated always as (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(heading, '') || ' ' || content)) stored
);

create index if not exists idx_e2m_chunks_embedding_hnsw
  on public.e2m_chunks using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

create index if not exists idx_e2m_chunks_tsv
  on public.e2m_chunks using gin (tsv);

create or replace function public.hybrid_search_e2m(
  query_text text,
  query_embedding vector(768),
  match_count int default 8,
  rrf_k int default 60
)
returns table (
  id bigint,
  url text,
  title text,
  category text,
  heading text,
  content text,
  vector_score float,
  lexical_score float,
  rrf_score float
)
language sql
as $$
  with vector_matches as (
    select
      c.id,
      (1 - (c.embedding <=> query_embedding))::float as v_score,
      row_number() over (order by c.embedding <=> query_embedding) as rank_ix
    from public.e2m_chunks c
    where c.embedding is not null
    order by c.embedding <=> query_embedding
    limit match_count * 3
  ),
  lexical_matches as (
    select
      c.id,
      ts_rank_cd(c.tsv, websearch_to_tsquery('english', query_text))::float as l_score,
      row_number() over (order by ts_rank_cd(c.tsv, websearch_to_tsquery('english', query_text)) desc) as rank_ix
    from public.e2m_chunks c
    where c.tsv @@ websearch_to_tsquery('english', query_text)
    limit match_count * 3
  ),
  fused as (
    select
      coalesce(v.id, l.id) as id,
      coalesce(v.v_score, 0.0) as vector_score,
      coalesce(l.l_score, 0.0) as lexical_score,
      (
        coalesce(1.0 / (rrf_k + v.rank_ix), 0.0) +
        coalesce(1.0 / (rrf_k + l.rank_ix), 0.0)
      )::float as rrf_score
    from vector_matches v
    full outer join lexical_matches l on v.id = l.id
  )
  select
    c.id,
    c.url,
    c.title,
    c.category,
    c.heading,
    c.content,
    f.vector_score,
    f.lexical_score,
    f.rrf_score
  from fused f
  join public.e2m_chunks c on c.id = f.id
  order by f.rrf_score desc
  limit match_count;
$$;

