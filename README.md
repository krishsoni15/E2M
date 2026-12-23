# E2M AI Sales Assistant (Unofficial Prototype)

An independent, unofficial **AI Sales Assistant prototype** built for **E2M Solutions** (`https://www.e2msolutions.com`), combining **WebHarvest** (website crawling & visual asset mirroring) with a **VectorMind-style Hybrid RAG pipeline** (dense vector search + BM25 lexical ranking + Reciprocal Rank Fusion).

- **Route `/`:** Exact mirrored E2M Solutions website (`public/e2m-clone/`) with a floating bottom-right **E2M AI Sales Chat** widget.
- **Route `/assistant`:** Full-screen 2-column workspace showing live **Lead Qualification**, **Plan Recommendation**, **RAG Telemetry**, **Grounding Scores**, and **Source Citations**.

---

## 1. Interview Pitch (What to Say Tomorrow)

> *"Before coming to the interview, I researched E2M's business model and noticed you build AI assistants and lead qualification systems for clients. To show how I'd combine my WebHarvest crawling project and VectorMind RAG architecture to solve a real business problem, I built an unofficial AI Sales Assistant prototype grounded on E2M's public website. It answers service questions with verified source citations, qualifies leads across turns by tracking platforms, hours, and budget, recommends the right pricing tier, avoids hallucinations, and hands off qualified leads to Book a Growth Call. Can I show you a quick live demo?"*

---

## 2. Tech Stack & Architecture

| Component | Technology Used | Purpose |
|---|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, Tailwind CSS v4, Lucide Icons | Mirrored E2M UI + bottom-right floating chat widget (`/`) and full qualification dashboard (`/assistant`) |
| **Backend** | Next.js Serverless API Routes (`/api/chat`, `/api/health`) | Hybrid search, lead qualification, LLM orchestration, grounding verification, caching |
| **Data Collection** | **WebHarvest** (`CrawlEngine`) + `cheerio` | Crawled 75 pages (0 errors), mirrored 206 homepage visual assets (`public/e2m-clone/`), extracted 59 canonical pages |
| **Embeddings** | Google Gemini `gemini-embedding-001` (`768`-dim) | Dense semantic vectors for priority sales/pricing/AI/service chunks and runtime queries |
| **Retrieval Engine** | **Hybrid Search** (Cosine Vector + BM25 + RRF) | Fuses semantic intent with exact keyword/pricing matches via Reciprocal Rank Fusion (`k = 60`) |
| **Vector Store** | Local JSON Vector Store (`data/e2m_knowledge.json`) + **Supabase `pgvector`** ready (`supabase/schema.sql`) | Works zero-config locally & on Vercel (`2.2 MB`), and switches to Supabase `hybrid_search_e2m` RPC when env vars are provided |
| **LLM** | **Groq** (`openai/gpt-oss-120b`) + **Google Gemini** (`gemini-2.5-flash`) | Fast low-latency sales responses with automatic failover + UI provider switcher |
| **Caching** | **Upstash Redis** + In-Memory TTL fallback (`lib/cache.ts`) | Caches responses by normalized query + recent conversation state (`0–2 ms` cache hits) |

### End-to-End Architecture Flow

```text
[Stage 1: Offline Ingestion]
  https://www.e2msolutions.com
       │
       ▼  WebHarvest CrawlEngine (HTTP + Playwright fallback)
  59 Canonical Pages + 206 Mirrored Visual Assets (public/e2m-clone/)
       │
       ▼  Structured HTML Extractor (scripts/ingest-e2m.ts)
  • Strips nav/header/footer chrome
  • Converts <div class="yes/no"> table cells into explicit Yes/No feature rows
  • Deduplicates repeated cross-page boilerplate paragraphs
  • Recursive chunking (~600 tokens, 70-token overlap) -> 552 semantic chunks
       │
       ▼  Gemini gemini-embedding-001 (768-dim)
  data/e2m_knowledge.json (2.2 MB)  ──or──▶  Supabase pgvector + tsvector GIN

[Stage 2: Online Query Pipeline — POST /api/chat]
  User Message + Chat History
       │
       ├──▶ 1. Lead Qualification State Machine (lib/salesEngine.ts)
       │       Extracts agencyType, services, platforms, monthlyHours, monthlyBudgetUsd
       │       Matches E2M plan & evaluates budgetFit (within_budget / over_budget)
       │
       ├──▶ 2. Cache Lookup (lib/cache.ts)
       │       SHA-256 key(message + historyTail + provider) -> Upstash Redis / TTL Map
       │
       ├──▶ 3. Context-Aware Hybrid Retrieval (lib/retrieval.ts)
       │       Builds query from current turn + last 2 user turns + extracted lead signals
       │       ├── Dense Vector Rank: Cosine similarity (768-dim Gemini embedding)
       │       ├── Lexical Rank: BM25 (k1=1.5, b=0.75, title/phrase boost)
       │       └── RRF Fusion (k=60) + Per-URL Diversity Cap (max 2 chunks/URL)
       │
       ├──▶ 4. Grounded LLM Generation (Groq openai/gpt-oss-120b -> Gemini 2.5 Flash)
       │       System prompt enforces strict grounding to retrieved chunks & verified plans
       │
       └──▶ 5. Post-Generation Grounding Check & Human Handoff
               Verifies numbers ($799, $1,299, $2,099, etc.) & token overlap against context
               Returns reply + clickable E2M citations + Grounding % + Growth Call CTA
```

---

## 3. Core Algorithms Explained

1. **BM25 Lexical Scoring (`lib/retrieval.ts`)**
   - Parameters: `k1 = 1.5` (term frequency saturation), `b = 0.75` (document length normalization), plus a `1.35x` exact-phrase match boost.
   - Why: Captures exact E2M terms like `"WordPress"`, `"Shopify"`, `"$1,299"`, `"GEO"`, `"Elementor"`, or `"AI Squad"` that pure embeddings sometimes blur.
2. **Dense Vector Cosine Similarity (`lib/retrieval.ts`)**
   - Embeds queries with `gemini-embedding-001` (`outputDimensionality: 768`) and computes cosine similarity against stored chunk vectors.
   - Why: Captures semantic intent (e.g., *"cheap plan for a small agency"* → `Starter $799/mo`).
3. **Reciprocal Rank Fusion — RRF (`lib/retrieval.ts`)**
   - Formula: `score(chunk) = 1 / (60 + rank_vector) + 1 / (60 + rank_bm25)`
   - Why: Vector cosine scores (`0.6–0.9`) and BM25 scores (`2.0–18.0`) live on incompatible scales. RRF combines their **ranks** instead of raw scores—requiring zero manual weight tuning.
4. **MMR-Style Page Diversity Cap**
   - Limits retrieval to at most `2` chunks per source URL so multi-part questions (like *"WordPress + Shopify + pricing"*) pull context from multiple relevant E2M pages instead of 4 chunks from one page.
5. **Deterministic Lead Qualification & Plan Recommender (`lib/salesEngine.ts`)**
   - Extracts `platforms`, `monthlyHours`, and `monthlyBudgetUsd` deterministically from the entire user conversation history (so the bot remembers prior turns even when the user asks a short follow-up like *"What if I also need Shopify?"*).
   - Evaluates against crawled E2M tiers:
     - **Starter:** `$799/mo` · 15–20 hrs · Any 1 platform
     - **Standard:** `$1,299/mo` · 30–35 hrs · Any 1 platform
     - **Pro:** `$2,099/mo` · 50–60 hrs · Any 2 platforms
     - **Advanced (Best Value):** `$3,999/mo` · 100–120 hrs · Multi-stack dedicated team
     - **AI Solutions:** AI Strategist Part-time (`$1,999/mo`), Full-time (`$3,999/mo`), AI Squad (`$9,999/mo`)
     - Discounts: Quarterly (`-10%`), Yearly (`-15%`), No contracts / minimums.
6. **Anti-Hallucination Grounding Score (`calculateGroundingScore`)**
   - Normalizes currency formatting (`$1,299` ↔ `$1299`), verifies every numeric claim in the LLM's reply exists in the retrieved context/verified pricing table, and computes a per-sentence grounding percentage (`high` ≥ 75%, `medium` ≥ 50%, `low` < 50%).

---

## 4. Interview Q&A Cheat Sheet

**Q1: Why did you use Hybrid Search (Vector + BM25 + RRF) instead of only Vector Search?**
> Vector search handles paraphrases and intent well, but in sales/pricing RAG, exact tokens like `"$1,299"`, `"Shopify"`, or `"GoHighLevel"` matter. BM25 guarantees exact matches rank high, and Reciprocal Rank Fusion (`k=60`) merges vector and BM25 rankings cleanly without fragile score-normalization weights.

**Q2: How do you prevent the LLM from hallucinating fake pricing or services?**
> Three layers: (1) Low temperature (`0.25`) + strict system instructions forbidding unverified prices/SLAs/URLs; (2) Retrieval-first grounding where the prompt only receives verified chunks and exact crawled pricing tables; (3) Post-generation `calculateGroundingScore()` checking numeric claims and token overlap against retrieved context.

**Q3: Why did WebHarvest need custom table parsing during ingestion?**
> E2M's pricing comparison tables represent Yes/No features using empty `<div class="yes"></div>` and `<div class="no"></div>` CSS icons. Plain text extraction produced blank cells. We used `cheerio` to translate `.yes`/`.no` elements into explicit `"Yes (Included)"` / `"No (Not included)"` Markdown rows before chunking.

**Q4: How does conversation memory work on short follow-ups like *"What if I also need Shopify?"*?**
> First, `extractLeadProfile()` aggregates entities across all prior user messages (so WordPress, `30` hours, and `$1,500` budget are preserved). Second, `/api/chat` constructs a context-aware retrieval query combining the latest message, recent user turns, and extracted lead signals before searching. Third, the last 10 turns are passed to the LLM.

**Q5: How does caching work, and why use both Upstash Redis and an in-memory TTL fallback?**
> Repeat/common sales queries are hashed (`SHA-256` of normalized query + recent history + provider) and served from Upstash Redis (`setex` 30-min TTL). If Redis credentials aren't configured in a local/demo environment, it falls back seamlessly to a bounded in-memory TTL map (`0–2 ms` latency).

**Q6: How would you scale this for production at E2M?**
> Enable Supabase `pgvector` + `tsvector` GIN using the included `supabase/schema.sql` (`hybrid_search_e2m` RPC), configure Upstash Redis for shared serverless caching across Vercel edge/lambda instances, add a scheduled WebHarvest incremental re-crawl webhook to keep pricing/blog chunks fresh, and stream qualified lead JSON directly into E2M's CRM (HubSpot/GoHighLevel) when booking a Growth Call.

---

## 5. Deploying to Vercel

1. Import `https://github.com/krishsoni15/E2M` in Vercel (`Framework Preset: Next.js`).
2. Add **Environment Variables** in Vercel Project Settings:
   - `GEMINI_API_KEY` *(Required — used for query embeddings & Gemini fallback)*
   - `GROQ_API_KEY` *(Required — primary fast LLM `openai/gpt-oss-120b`)*
   - `DEFAULT_LLM_PROVIDER` = `groq` *(Optional)*
   - `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` *(Optional — enables `pgvector` RPC)*
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` *(Optional — enables distributed Redis cache)*
3. Deploy — `next.config.ts` traces `data/e2m_knowledge.json` into `/api/**` automatically, and `scripts/crawl-e2m.ts` has zero external workspace dependencies.

---

## 6. Running Locally

```bash
npm install
cp .env.example .env.local   # Add GEMINI_API_KEY and GROQ_API_KEY
npm run build
PORT=3005 npm run start
```

Verify end-to-end:
```bash
VERIFY_BASE_URL=http://127.0.0.1:3005 npx tsx scripts/verify-e2m.ts
```

> **Disclaimer:** Unofficial prototype built solely from publicly available E2M Solutions website content for demonstration purposes.
