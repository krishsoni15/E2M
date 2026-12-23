# E2M AI Sales Assistant (Unofficial Prototype)

An independent, unofficial **AI Sales Assistant prototype** built for **E2M Solutions** (`https://www.e2msolutions.com`), combining **WebHarvest** (website crawling & asset mirroring) with a **VectorMind-style Hybrid RAG pipeline** (dense embeddings + BM25 lexical search + Reciprocal Rank Fusion).

The live demo serves the mirrored E2M website with a floating bottom-right **E2M AI Sales Chat** widget at `/` and a full-screen **RAG & Lead Qualification Dashboard** at `/assistant`.

---

## What It Uses (Tech Stack)

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, Tailwind CSS v4, Lucide Icons | Mirrored E2M site + floating bottom-right chat widget (`/`) and full dashboard (`/assistant`) |
| **Backend** | Next.js API Routes (`/api/chat`, `/api/health`) | Hybrid retrieval, lead qualification, LLM orchestration, grounding verification, caching |
| **Data Collection** | **WebHarvest** (`CrawlEngine`) + `cheerio` | Crawls E2M public pages, mirrors homepage visual assets (`public/e2m-clone/`), and parses structured pricing tables |
| **Embeddings** | Google Gemini (`gemini-embedding-001`, 768-dim) | Generates dense vector embeddings for priority knowledge chunks & incoming queries |
| **Retrieval** | Hybrid Search (**Cosine Vector + BM25 + RRF**) | Combines semantic similarity and exact keyword matching with Reciprocal Rank Fusion (`k=60`) |
| **Database / Vector Store** | Local JSON Vector Store (`data/e2m_knowledge.json`) + **Supabase `pgvector`** ready (`supabase/schema.sql`) | Serves hybrid search out of the box locally; switches automatically to Supabase `hybrid_search_e2m` RPC when Supabase env vars are configured |
| **LLM** | **Groq** (`openai/gpt-oss-120b`) + **Google Gemini** (`gemini-2.5-flash`) | Fast sales responses with automatic provider failover and UI toggle |
| **Caching** | **Upstash Redis** + In-Memory TTL fallback (`lib/cache.ts`) | Caches conversation-state responses (sub-millisecond hits) |

---

## How the RAG & Sales Pipeline Works

```text
1. CRAWL (WebHarvest)
   https://www.e2msolutions.com
   ├── Multi-page crawl -> 59 canonical pages extracted (pricing tables, services, AI solutions, FAQs, Growth Call)
   └── Single-page asset mirror -> public/e2m-clone/ (HTML, CSS, fonts, JS, images)

2. EXTRACT & EMBED (scripts/ingest-e2m.ts)
   ├── Converts HTML pricing tables (<div class="yes/no">) into structured Yes/No rows
   ├── Deduplicates repeated boilerplate across pages -> 552 semantic chunks
   └── Embeds top priority sales/pricing/AI/service chunks via Gemini gemini-embedding-001 (768-dim)

3. ONLINE QUERY PIPELINE (POST /api/chat)
   User Message + Conversation History
   ├── Lead Qualification Engine (lib/salesEngine.ts)
   │   └── Extracts agencyType, servicesNeeded, platforms, monthlyHours, monthlyBudgetUsd -> matches E2M plan & budgetFit
   ├── Cache Check (lib/cache.ts)
   │   └── Checks Upstash Redis / TTL cache by normalized message + history tail + provider
   ├── Hybrid Search (lib/retrieval.ts)
   │   ├── Embeds context-aware query via Gemini (768-dim)
   │   ├── Scores Vector Cosine + BM25 lexical relevance across all 552 chunks
   │   ├── Merges rankings via Reciprocal Rank Fusion (RRF, k=60) with per-URL diversity cap
   │   └── Extracts verifiable source citations (URL, page title, heading, snippet)
   ├── Grounded Generation (Groq / Gemini)
   │   └── Strict system prompt restricts claims to retrieved E2M context & verified pricing tables
   └── Anti-Hallucination Grounding Score + Human Handoff
       └── Verifies numbers & claims against retrieved context -> surfaces "Book a Growth Call" CTA when ready
```

---

## Key Features Demonstrated

- **Website Knowledge & Citations**: Answers questions across E2M's white-label WordPress, Shopify, Webflow, SEO/GEO, PPC, and AI services with clickable source links to `e2msolutions.com`.
- **Budget & Plan Recommendation**:
  - Core Plans: **Starter** (`$799/mo`, 15–20 hrs, 1 platform), **Standard** (`$1,299/mo`, 30–35 hrs, 1 platform), **Pro** (`$2,099/mo`, 50–60 hrs, 2 platforms), **Advanced** (`$3,999/mo`, 100–120 hrs, multi-stack).
  - White-Label AI Solutions: **AI Strategist Part-time** (`$1,999/mo`), **AI Strategist Full-time** (`$3,999/mo`), **AI Squad** (`$9,999/mo`).
- **Conversation Memory & Lead Qualification**: Remembers prior turns (e.g., WordPress + 30 hrs + `$1,500` budget → recommends **Standard**; adding Shopify → flags **Pro** at `$2,099/mo` as exceeding `$1,500` budget and offers a tailored **Growth Call**).
- **Hallucination Prevention**: Refuses to invent unsupported pricing or services and computes a per-response grounding score.
- **Human Handoff**: Directs qualified or custom-scope prospects to `https://www.e2msolutions.com/book-a-growth-call`.

---

## Project Structure

```text
e2m-ai-sales-assistant/
├── app/
│   ├── page.tsx                  # Cloned E2M site + floating bottom-right AI chat widget
│   ├── assistant/page.tsx        # Full 2-column chat + live Lead Qualification & RAG telemetry UI
│   └── api/
│       ├── chat/route.ts         # Hybrid RAG + lead extraction + LLM + caching endpoint
│       └── health/route.ts       # Knowledge base & provider status endpoint
├── components/
│   ├── FloatingChatWidget.tsx    # Bottom-right floating widget for cloned site
│   ├── ChatInterface.tsx         # Full-page chat UI (/assistant)
│   ├── LeadSidebar.tsx           # Live lead score, plan matcher & RAG telemetry
│   └── MarkdownText.tsx          # Safe markdown renderer for assistant replies
├── lib/
│   ├── retrieval.ts              # Hybrid search (Gemini 768d vector + BM25 + RRF + Supabase RPC)
│   ├── salesEngine.ts            # Lead extractor, plan recommender, Groq/Gemini LLM, grounding check
│   ├── cache.ts                  # Upstash Redis + in-memory TTL cache
│   └── types.ts                  # Shared TypeScript interfaces
├── scripts/
│   ├── crawl-e2m.ts              # WebHarvest crawl runner
│   ├── ingest-e2m.ts             # HTML extraction, chunking & Gemini embedding builder
│   └── verify-e2m.ts             # End-to-end conversation, cache & anti-hallucination verifier
├── supabase/schema.sql           # Optional pgvector + tsvector hybrid_search_e2m SQL schema
├── data/e2m_knowledge.json       # Crawled & indexed E2M knowledge base (59 pages, 552 chunks)
└── public/e2m-clone/             # WebHarvest visual mirror of e2msolutions.com (206 assets)
```

---

## Running Locally

```bash
npm install
cp .env.example .env.local   # Set GEMINI_API_KEY and GROQ_API_KEY
npm run ingest               # Builds data/e2m_knowledge.json from WebHarvest crawl
npm run build
PORT=3005 npm run start
```

Open:
- `http://localhost:3005` — Mirrored E2M site with floating bottom-right **E2M AI Sales Chat**
- `http://localhost:3005/assistant` — Full **Lead Qualification & RAG Telemetry** dashboard

Run the automated end-to-end test suite:
```bash
VERIFY_BASE_URL=http://127.0.0.1:3005 npx tsx scripts/verify-e2m.ts
```

> **Note:** Labeled as an **Unofficial Prototype** built solely from publicly available E2M Solutions website content for demonstration purposes.
