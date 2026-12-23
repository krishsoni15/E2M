import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { Citation } from './types';

export interface KnowledgeChunk {
  id: string;
  url: string;
  title: string;
  category: string;
  heading: string;
  content: string;
  tokenCount: number;
  embedding: number[];
}

export interface KnowledgeBase {
  generatedAt: string;
  pageCount: number;
  chunkCount: number;
  pages: Array<{
    url: string;
    slug: string;
    title: string;
    category: string;
    description: string;
  }>;
  chunks: KnowledgeChunk[];
}

export interface HybridRetrievalResult {
  chunks: Array<{
    chunk: KnowledgeChunk;
    vectorScore: number;
    lexicalScore: number;
    fusedScore: number;
  }>;
  citations: Citation[];
  mode: 'supabase-pgvector-hybrid' | 'local-hybrid-vector-bm25' | 'lexical-fallback';
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'they', 'their', 'it', 'its',
  'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'as',
  'and', 'or', 'but', 'if', 'so', 'that', 'this', 'these', 'those', 'what',
  'which', 'who', 'how', 'when', 'where', 'why', 'do', 'does', 'did', 'can',
  'could', 'would', 'should', 'will', 'need', 'want', 'also', 'just', 'have', 'has',
]);

let cachedKB: KnowledgeBase | null = null;
let cachedIdf: Map<string, number> | null = null;

export function getKnowledgeBase(): KnowledgeBase {
  if (cachedKB) return cachedKB;
  const kbPath = path.resolve(process.cwd(), 'data', 'e2m_knowledge.json');
  if (!fs.existsSync(kbPath)) {
    throw new Error('Knowledge base not found at data/e2m_knowledge.json. Run `npm run ingest` first.');
  }
  cachedKB = JSON.parse(fs.readFileSync(kbPath, 'utf8')) as KnowledgeBase;
  return cachedKB;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9$]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function getIdfMap(chunks: KnowledgeChunk[]): Map<string, number> {
  if (cachedIdf) return cachedIdf;
  const df = new Map<string, number>();
  for (const c of chunks) {
    const unique = new Set(tokenize(`${c.title} ${c.heading} ${c.content}`));
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }
  const N = Math.max(chunks.length, 1);
  const idf = new Map<string, number>();
  for (const [term, count] of df.entries()) {
    idf.set(term, Math.log(1 + (N - count + 0.5) / (count + 0.5)));
  }
  cachedIdf = idf;
  return idf;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

function computeBm25Score(queryTokens: string[], chunk: KnowledgeChunk, idf: Map<string, number>, avgLen: number): number {
  if (queryTokens.length === 0) return 0;
  const k1 = 1.5;
  const b = 0.75;
  const docTokens = tokenize(`${chunk.title} ${chunk.title} ${chunk.heading} ${chunk.content}`);
  const tf = new Map<string, number>();
  for (const t of docTokens) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  const dl = Math.max(docTokens.length, 1);
  let score = 0;
  for (const qt of queryTokens) {
    const f = tf.get(qt) || 0;
    if (f === 0) continue;
    const termIdf = idf.get(qt) || 1;
    score += termIdf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * dl) / avgLen)));
  }
  // Exact phrase / title bonus
  const joined = queryTokens.join(' ');
  const haystack = `${chunk.title} ${chunk.heading} ${chunk.content}`.toLowerCase();
  if (joined.length >= 4 && haystack.includes(joined)) {
    score *= 1.35;
  }
  return score;
}

async function embedQueryGemini(query: string): Promise<number[] | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: { parts: [{ text: query.slice(0, 2000) }] },
          outputDimensionality: 768,
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const values = data?.embedding?.values;
    return Array.isArray(values) ? values : null;
  } catch {
    return null;
  }
}

async function trySupabaseHybridSearch(
  query: string,
  queryEmbedding: number[],
  matchCount: number
): Promise<HybridRetrievalResult | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceKey) return null;

  try {
    const supabase = createClient(supabaseUrl, serviceKey);
    const { data, error } = await supabase.rpc('hybrid_search_e2m', {
      query_text: query,
      query_embedding: queryEmbedding,
      match_count: matchCount,
    });
    if (error || !Array.isArray(data) || data.length === 0) return null;

    const chunks = data.map((row: any) => ({
      chunk: {
        id: String(row.id),
        url: row.url,
        title: row.title,
        category: row.category,
        heading: row.heading || row.title,
        content: row.content,
        tokenCount: Math.ceil((row.content || '').length / 4),
        embedding: [],
      },
      vectorScore: Number(row.vector_score || 0),
      lexicalScore: Number(row.lexical_score || 0),
      fusedScore: Number(row.rrf_score || 0),
    }));

    return {
      chunks,
      citations: buildUniqueCitations(chunks),
      mode: 'supabase-pgvector-hybrid',
    };
  } catch {
    return null;
  }
}

function buildUniqueCitations(
  ranked: Array<{ chunk: KnowledgeChunk; fusedScore: number; vectorScore: number; lexicalScore: number }>
): Citation[] {
  const byUrl = new Map<string, Citation>();
  for (const item of ranked) {
    const existing = byUrl.get(item.chunk.url);
    const bodyLines = item.chunk.content.split('\n\n').slice(1).join(' ').replace(/\s+/g, ' ').trim();
    const snippet = (bodyLines || item.chunk.content).slice(0, 220);
    if (!existing) {
      byUrl.set(item.chunk.url, {
        id: item.chunk.id,
        title: item.chunk.title,
        url: item.chunk.url,
        heading: item.chunk.heading,
        category: item.chunk.category,
        snippet,
        score: Number(item.fusedScore.toFixed(4)),
      });
    }
  }
  return Array.from(byUrl.values()).slice(0, 5);
}

export async function hybridSearchE2M(query: string, topK = 8): Promise<HybridRetrievalResult> {
  const kb = getKnowledgeBase();
  const queryEmbedding = await embedQueryGemini(query);

  if (queryEmbedding) {
    const sbHit = await trySupabaseHybridSearch(query, queryEmbedding, topK);
    if (sbHit) return sbHit;
  }

  const queryTokens = tokenize(query);
  const idf = getIdfMap(kb.chunks);
  const avgLen =
    kb.chunks.reduce((sum, c) => sum + Math.max(c.tokenCount, 1), 0) / Math.max(kb.chunks.length, 1);

  // Rank 1: Vector similarity
  const vectorScored = kb.chunks.map((chunk) => ({
    chunk,
    score: queryEmbedding && chunk.embedding?.length ? cosineSimilarity(queryEmbedding, chunk.embedding) : 0,
  }));
  vectorScored.sort((a, b) => b.score - a.score);
  const vectorRank = new Map<string, number>();
  vectorScored.slice(0, 30).forEach((item, idx) => vectorRank.set(item.chunk.id, idx + 1));

  // Rank 2: BM25 lexical score
  const lexicalScored = kb.chunks.map((chunk) => ({
    chunk,
    score: computeBm25Score(queryTokens, chunk, idf, avgLen),
  }));
  lexicalScored.sort((a, b) => b.score - a.score);
  const lexicalRank = new Map<string, number>();
  lexicalScored.slice(0, 30).forEach((item, idx) => {
    if (item.score > 0) lexicalRank.set(item.chunk.id, idx + 1);
  });

  // Reciprocal Rank Fusion (RRF, k=60)
  const k = 60;
  const vectorMap = new Map(vectorScored.map((v) => [v.chunk.id, v.score]));
  const lexicalMap = new Map(lexicalScored.map((l) => [l.chunk.id, l.score]));

  const fused = kb.chunks.map((chunk) => {
    const vr = vectorRank.get(chunk.id);
    const lr = lexicalRank.get(chunk.id);
    const rrf = (vr ? 1 / (k + vr) : 0) + (lr ? 1 / (k + lr) : 0);
    return {
      chunk,
      vectorScore: vectorMap.get(chunk.id) || 0,
      lexicalScore: lexicalMap.get(chunk.id) || 0,
      fusedScore: rrf,
    };
  });

  fused.sort((a, b) => b.fusedScore - a.fusedScore);

  // MMR-style page diversity cap: max 2 chunks per URL in topK so multi-topic questions get broad coverage
  const selected: typeof fused = [];
  const urlCounts = new Map<string, number>();
  for (const item of fused) {
    if (selected.length >= topK) break;
    if (item.fusedScore <= 0 && selected.length >= 3) break;
    const count = urlCounts.get(item.chunk.url) || 0;
    if (count >= 2) continue;
    urlCounts.set(item.chunk.url, count + 1);
    selected.push(item);
  }

  return {
    chunks: selected,
    citations: buildUniqueCitations(selected),
    mode: queryEmbedding ? 'local-hybrid-vector-bm25' : 'lexical-fallback',
  };
}

