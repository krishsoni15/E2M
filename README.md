# E2M AI Sales Assistant (Unofficial Prototype)

> **WebHarvest** (Website Crawling & Asset Mirroring) + **VectorMind / VectorGallery** (Hybrid Vector + BM25 RAG & Grounding) unified into a production-ready **AI Sales Assistant, Plan Recommender, and Lead Qualification System** — usable both as an unofficial E2M Solutions prototype and as an open developer template for **any** company website.

[![Next.js](https://img.shields.io/badge/Next.js-16.2-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38B2AC?style=flat-square&logo=tailwind-css)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-pgvector%20Ready-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![Groq](https://img.shields.io/badge/LLM-Groq%20%2B%20Gemini-F55036?style=flat-square)](https://groq.com/)

- **Route `/`:** Full mirrored E2M Solutions website (`public/e2m-clone/`, 206 localized assets) with a floating bottom-right **E2M AI Sales Chat** widget.
- **Route `/assistant`:** Full-screen 2-column workspace displaying live **Lead Qualification Progress**, **Plan & Budget Fit**, **RAG Telemetry**, **Grounding Scores**, and **Verified Source Citations**.

---

## Table of Contents

1. [Why I Built This & What Problem It Solves](#1-why-i-built-this--what-problem-it-solves)
2. [How It Learns & Answers (RAG vs Fine-Tuning)](#2-how-it-learns--answers-rag-vs-fine-tuning)
3. [How It Combines WebHarvest + VectorMind](#3-how-it-combines-webharvest--vectormind)
4. [System Architecture & Pipeline](#4-system-architecture--pipeline)
5. [Algorithms Explained (Step-by-Step)](#5-algorithms-explained-step-by-step)
6. [Security, Privacy & Anti-Hallucination Guardrails](#6-security-privacy--anti-hallucination-guardrails)
7. [Developer Quickstart (Adapt for Any Website)](#7-developer-quickstart-adapt-for-any-website)
8. [Deploying to Vercel & Optional Supabase / Redis](#8-deploying-to-vercel--optional-supabase--redis)
9. [Interview Pitch & Technical Q&A Cheat Sheet](#9-interview-pitch--technical-qa-cheat-sheet)

---

## 1. Why I Built This & What Problem It Solves

### Business Problem
Agencies evaluating a white-label partner rarely have simple yes/no questions. They ask multi-variable questions like:
- *"I run a digital agency and need WordPress development."*
- *"We need ~30 hours/month with a $1,500 budget."*
- *"What if we also add Shopify?"*

Static pricing tables force visitors to read multiple service pages, manually cross-check platform limits (`1` platform vs `2` platforms vs `multi-stack`), and guess whether their budget fits before booking a call.

### Technical & RAG Problems Solved

| Challenge | What Fails in Naive Chatbots | How This System Solves It |
|---|---|---|
| **Exact Pricing vs Intent** | Pure vector search blurs numbers (`$1,299` vs `$2,099`) and platform names (`Shopify` vs `WooCommerce`) | **Hybrid Search** fusing 768-dim Gemini embeddings with BM25 lexical scoring via Reciprocal Rank Fusion (`k=60`) |
| **HTML Icon Pricing Tables** | E2M pricing tables render Yes/No features as empty `<div class="yes"></div>` / `<div class="no"></div>` CSS cells, leaving plain scrapers blind | Custom `cheerio` table parser translates `.yes`/`.no` cells into structured `"Yes (Included)"` / `"No (Not included)"` rows |
| **Context Loss on Short Follow-Ups** | Asking *"What if I also need Shopify?"* lacks `"WordPress"`, `"30 hours"`, and `"$1,500"` in the last query | **Multi-turn Lead State Machine** aggregates entities across prior turns and builds context-aware retrieval queries |
| **LLM Hallucinations** | Unconstrained LLMs invent discounts, SLAs, or fake URLs | Strict context-only system prompt + post-generation **Grounding Score** verifying every number & claim |
| **Repeated Boilerplate Noise** | 25+ white-label pages share identical FAQ/testimonial blocks that crowd out unique chunks | Cross-page SHA-1 paragraph deduplication reduces 1,180 raw chunks to **552 dense unique chunks** |

---

## 2. How It Learns & Answers (RAG vs Fine-Tuning)

> **Short Interview Answer:** *We did **not** train or fine-tune custom model weights. Instead, the assistant uses **Retrieval-Augmented Generation (RAG)** + **In-Context Learning** on top of pre-trained foundation models (`Groq openai/gpt-oss-120b` and `Gemini 2.5 Flash`).*

### Why RAG Instead of Fine-Tuning?
- **Live Up-to-Date Facts:** When E2M updates pricing, plans, or services, you simply re-run `npm run crawl && npm run ingest` (~2 minutes) instead of retraining model weights.
- **Verifiable Citations:** RAG retrieves the exact source chunks and URLs so every answer links back to real `e2msolutions.com` pages.
- **Lower Hallucination Risk:** Fine-tuning bakes static patterns into weights; RAG grounds each answer in retrieved evidence at inference time.

### How It "Learns" the Website (Offline Indexing)
1. **Crawl:** WebHarvest crawls `59` canonical E2M pages (`scripts/ingest-e2m.ts`).
2. **Parse & Clean:** Removes navigation/footer boilerplate, turns `<div class="yes/no">` pricing tables into explicit `Yes (Included)` / `No (Not included)` text, and deduplicates repeated paragraphs.
3. **Chunk & Embed:** Splits pages into `552` overlapping chunks (`~600` tokens each) and embeds priority sales/pricing/AI chunks into `768`-dim vectors via `gemini-embedding-001` (stored in `data/e2m_knowledge.json` or Supabase `pgvector`).

### How It Answers a User Question (Runtime Inference)
1. **Remember & Qualify (`extractLeadProfile`):** Reads all user turns so far to extract platforms (`WordPress`, `Shopify`), hours (`30`), and budget (`$1,500`), and matches the right plan tier.
2. **Search (`hybridSearchE2M`):** Runs both **Vector Cosine Similarity** + **BM25 Keyword Search** across the `552` chunks, fusing rankings with **Reciprocal Rank Fusion (`k=60`)** to select the top `4` diverse chunks.
3. **Prompt & Generate (`generateSalesReply`):** Sends the system instructions + verified pricing summary + retrieved `4` chunks + last `10` conversation turns to Groq (`openai/gpt-oss-120b`) or Gemini (`gemini-2.5-flash`) at low temperature (`0.25`).
4. **Verify & Cite (`calculateGroundingScore`):** Checks that prices/numbers and claims match the retrieved E2M context, attaches clickable source URLs, and surfaces a **Book a Growth Call** handoff button when appropriate.

---

## 3. How It Combines WebHarvest + VectorMind

This repository brings together architectural patterns from two of my earlier projects:

1. **[WebHarvest](https://github.com/krishsoni15/WebHarvest) — Data Collection & Website Mirroring**
   - Uses `CrawlEngine` (HTTP fast path + adaptive Playwright Chromium fallback, concurrency control, DNS/redirect safety, and offline asset localization).
   - Captured **75 pages** (`0` errors) for the RAG corpus and mirrored **206 visual assets** (stylesheets, `New Grotesk` fonts, scripts, SVGs, `.webp`/`.png` images) into `public/e2m-clone/` so the assistant runs directly on top of the cloned site.
   - Includes a standalone `fetch` + `cheerio` crawler fallback in `scripts/crawl-e2m.ts` so the repository builds and runs independently on Vercel without external workspace dependencies.

2. **[VectorMind / VectorGallery](https://github.com/krishsoni15/VectorGallery) — Hybrid RAG & Grounding Engine**
   - Dual-mode vector architecture: zero-config local vector store (`data/e2m_knowledge.json`, `2.2 MB`) out of the box, with a drop-in **Supabase `pgvector` + `tsvector` GIN** schema (`supabase/schema.sql`, `hybrid_search_e2m` RPC) for cloud scale.
   - Multi-signal retrieval (dense embeddings + lexical smart matching + RRF fusion), response caching (Upstash Redis + TTL fallback), and post-generation grounding verification.

---

## 4. System Architecture & Pipeline

```text
═══════════════════════════════════════════════════════════════════════════════
STAGE 1: OFFLINE CRAWL, EXTRACTION & EMBEDDING (WebHarvest + scripts/ingest-e2m.ts)
═══════════════════════════════════════════════════════════════════════════════
  Target Website (https://www.e2msolutions.com)
       │
       ├──▶ WebHarvest Visual Mirror ──▶ public/e2m-clone/ (HTML, CSS, Fonts, JS, Images)
       │
       └──▶ WebHarvest Page Crawl (59 Canonical Pages)
                 │
                 ▼  DOM Sanitizer & Table Normalizer (cheerio)
            • Removes <header>, <footer>, <nav>, <script>, <style>, <svg>
            • Converts <table> + <div class="yes/no"> into structured Markdown rows
            • Cross-page SHA-1 paragraph deduplication (>90 chars)
                 │
                 ▼  Overlapping Chunker (~600 tokens, 70-token overlap)
            552 Semantic Chunks (with Source URL, Title, Section Heading)
                 │
                 ▼  Gemini gemini-embedding-001 (768-dim, priority-ordered)
            data/e2m_knowledge.json (2.2 MB)  ──or──▶  Supabase pgvector + GIN tsvector

═══════════════════════════════════════════════════════════════════════════════
STAGE 2: ONLINE RAG & LEAD QUALIFICATION PIPELINE (POST /api/chat)
═══════════════════════════════════════════════════════════════════════════════
  User Message + Conversation History (up to 12 turns)
       │
       ├──▶ [1] Lead Qualification Extractor (lib/salesEngine.ts)
       │         Extracts: agencyType, servicesNeeded, platforms,
       │                   monthlyHours, monthlyBudgetUsd, recommendedPlan, budgetFit
       │
       ├──▶ [2] Cache Lookup (lib/cache.ts)
       │         SHA-256 key(normalizedMessage + last4Turns + provider)
       │         ──▶ Upstash Redis (30m TTL) or In-Memory TTL Map (0–2ms HIT)
       │
       ├──▶ [3] Context-Aware Hybrid Retrieval (lib/retrieval.ts)
       │         Query = message + last 2 user turns + extracted lead keywords
       │         ├── Vector Rank: Cosine similarity vs 768-dim Gemini embeddings
       │         ├── Lexical Rank: BM25 (k1=1.5, b=0.75, phrase 1.35x boost)
       │         └── RRF Fusion (k=60) + Per-URL Diversity Cap (max 2 chunks/URL)
       │
       ├──▶ [4] Grounded Generation (Groq openai/gpt-oss-120b -> Gemini 2.5 Flash)
       │         Top 4 chunks (trimmed to 1200 chars each) + Lead Profile + Plan Table
       │
       └──▶ [5] Grounding Verifier & Handoff (lib/salesEngine.ts)
                 Checks numeric & token overlap -> Grounding % (high/medium/low)
                 Returns reply + clickable Citations + Lead Profile + Growth Call CTA
```

---

## 5. Algorithms Explained (Step-by-Step)

### A. Cross-Page Boilerplate Deduplication & Table Normalization (`scripts/ingest-e2m.ts`)
- **Table Parsing:** Before removing SVGs/chrome, every `<table>` is parsed row-by-row. Empty icon cells containing `.yes` or `.no` classes become `"Yes (Included)"` / `"No (Not included)"`.
- **Paragraph Deduplication:** Across 59 pages, repeated marketing/FAQ paragraphs (`> 90` chars) are hashed and stored once via a global `Set<string>`, preventing duplicate boilerplate from dominating top-$K$ retrieval.
- **Priority Embedding:** Core sales, pricing, WordPress, Shopify, AI Solutions, and Growth Call chunks are ranked first and embedded into `768`-dimensional vectors with `gemini-embedding-001` (staying safely inside free-tier TPM quotas), while BM25 indexes all `552` chunks.

### B. BM25 Lexical Scoring (`lib/retrieval.ts`)
Ranks chunks by exact term relevance with length normalization:

$$\text{BM25}(q, d) = \sum_{t \in q} \text{IDF}(t) \cdot \frac{f(t, d) \cdot (k_1 + 1)}{f(t, d) + k_1 \cdot \left(1 - b + b \cdot \frac{|d|}{\text{avgdl}}\right)}$$

- Uses $k_1 = 1.5$ (term frequency saturation), $b = 0.75$ (length normalization), stop-word filtering, double-weighted page titles, and a **$1.35\times$ exact-phrase bonus** when multi-word query phrases appear verbatim.

### C. Dense Vector Cosine Similarity (`lib/retrieval.ts`)
Embeds the context-enriched query into $\mathbb{R}^{768}$ using `gemini-embedding-001` and computes:

$$\cos(\mathbf{q}, \mathbf{c}) = \frac{\mathbf{q} \cdot \mathbf{c}}{\|\mathbf{q}\| \, \|\mathbf{c}\|}$$

If embedding calls fail or rate-limit at runtime, retrieval degrades gracefully to `lexical-fallback` using BM25 without crashing the chat.

### D. Reciprocal Rank Fusion — RRF (`lib/retrieval.ts`)
Because cosine similarity ($[0, 1]$) and BM25 scores ($[0, \infty)$) are on incompatible scales, RRF merges their **rank positions** ($r_{\text{vec}}, r_{\text{bm25}}$ over top-30 candidates each) with smoothing constant $k = 60$:

$$\text{RRF}(c) = \frac{1}{60 + r_{\text{vec}}(c)} + \frac{1}{60 + r_{\text{bm25}}(c)}$$

### E. Per-URL Diversity Filtering (MMR-Style Cap)
When selecting top $K = 4$ chunks for the LLM prompt, at most `2` chunks per canonical URL are kept. This guarantees multi-topic queries (e.g., *"WordPress + Shopify + pricing"*) pull evidence from multiple distinct E2M pages.

### F. Deterministic Lead Qualification & Plan Matching (`lib/salesEngine.ts`)
Instead of relying solely on LLM memory, `extractLeadProfile()` scans all user turns deterministically using regex/entity rules:
- Extracts `agencyType`, `servicesNeeded`, `platforms` (WordPress, Shopify, WooCommerce, Webflow, BigCommerce, GoHighLevel, Wix, Duda, Framer), `monthlyHours`, and `monthlyBudgetUsd` (supporting `$1,500`, `1.5k`, etc.).
- Computes `recommendedPlan`, `budgetFit` (`within_budget` / `over_budget`), `qualificationScore` (`0–100%`), `missingInfo`, and `handoffRecommended`.
- **Verified Plan Rules:**
  - **Starter:** `$799/mo` · 15–20 hrs · Any 1 platform
  - **Standard:** `$1,299/mo` · 30–35 hrs · Any 1 platform
  - **Pro:** `$2,099/mo` · 50–60 hrs · Any 2 platforms
  - **Advanced (Best Value):** `$3,999/mo` · 100–120 hrs · Multi-stack dedicated team
  - **AI Solutions:** AI Strategist Part-time (`$1,999/mo`), Full-time (`$3,999/mo`), AI Squad (`$9,999/mo`)

### G. Post-Generation Grounding Verifier (`calculateGroundingScore`)
1. Normalizes numbers (`$1,299` $\to$ `1299`) and punctuation across the generated answer and retrieved context.
2. Verifies every dollar figure / multi-digit number in each declarative sentence exists in the retrieved context or verified plan reference, and requires $\ge 45\%$ token overlap with the context.
3. Outputs a transparent `score` (`0–100%`) and `level` (`high` / `medium` / `low`) displayed on every assistant response.

---

## 6. Security, Privacy & Anti-Hallucination Guardrails

| Security Layer | Implementation | Why It Matters |
|---|---|---|
| **Server-Side Secret Isolation** | `GEMINI_API_KEY`, `GROQ_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `UPSTASH_REDIS_REST_TOKEN` are read exclusively inside Next.js API routes (`app/api/**`) and excluded from git via `.gitignore` (`.env*.local`) | Zero API keys or credentials are ever exposed in client-side JavaScript bundles |
| **Input Validation & Bounds** | `POST /api/chat` validates payload structure, restricts roles to `user \| assistant`, caps `message` at `2,000` chars, and truncates history to the last `12` turns | Prevents prompt-stuffing DoS, token exhaustion, and malformed role injection |
| **XSS-Safe Rendering** | [MarkdownText.tsx](file:///home/krish/Desktop/Projects/e2m-ai-sales-assistant/components/MarkdownText.tsx) parses markdown into pure React elements without `dangerouslySetInnerHTML` and only renders `http://` / `https://` links (`rel="noopener noreferrer"`) | Eliminates HTML/script injection (`javascript:` URLs or raw `<script>` tags) from LLM output |
| **Iframe Link Isolation** | Mirrored links inside `public/e2m-clone/index.html` open external pages in `_blank` with `noopener noreferrer` | Prevents `X-Frame-Options: SAMEORIGIN` errors and tab-nabbing |
| **Crawler Action & Scope Safety** | WebHarvest's `CrawlPolicy` + `ScopeEnforcer` enforce same-origin boundaries, block destructive routes (`/logout`, `/checkout`, `/stripe/**`, `/billing/cancel`), and `RedirectGuard` checks DNS/redirect hops | Prevents SSRF, open-redirect loops, and accidental state-mutating requests during crawls |
| **Hallucination & Prompt-Injection Defense** | Strict system prompt boundaries + low temperature (`0.25`) + post-generation numeric/token grounding verification | Prevents fabricated pricing, unauthorized discounts, or unverified claims |

---

## 7. Developer Quickstart (Adapt for Any Website)

Any developer can fork this repository and turn it into an AI sales/support assistant for **any website** in 4 steps:

### Prerequisites
- Node.js `>= 20`
- A free [Google AI Studio](https://aistudio.google.com) key (`GEMINI_API_KEY`) and/or [Groq Console](https://console.groq.com) key (`GROQ_API_KEY`)

### Step 1: Clone & Install
```bash
git clone https://github.com/krishsoni15/E2M.git
cd E2M
npm install
cp .env.example .env.local
```
Edit `.env.local`:
```env
GEMINI_API_KEY=your_gemini_key
GROQ_API_KEY=your_groq_key
DEFAULT_LLM_PROVIDER=groq
```

### Step 2: Run Locally (Uses Pre-Indexed E2M Knowledge Base)
```bash
npm run build
PORT=3005 npm run start
```
Open:
- `http://localhost:3005` — Mirrored website + floating bottom-right AI chat widget
- `http://localhost:3005/assistant` — Full 2-column Lead Qualification & RAG Telemetry dashboard

### Step 3: Verify End-to-End
```bash
VERIFY_BASE_URL=http://127.0.0.1:3005 npx tsx scripts/verify-e2m.ts
```

### Step 4: Customize for Another Website
1. Update the seed URL in `scripts/crawl-e2m.ts` (or point `WEBHARVEST_CRAWL_DIR` at any WebHarvest crawl output directory).
2. Run:
   ```bash
   npm run crawl
   npm run ingest
   ```
3. Update `VERIFIED_PLAN_TEXT` and `extractLeadProfile()` in `lib/salesEngine.ts` to match your target product tiers and qualification fields.
4. Optionally replace `public/e2m-clone/` with your own mirrored site (or make `app/page.tsx` render `ChatInterface` directly).

---

## 8. Deploying to Vercel & Optional Supabase / Redis

### Vercel Deployment (Zero-Database Mode — Works Immediately)
1. Import this repository into [Vercel](https://vercel.com/new) (`Framework Preset: Next.js`).
2. Add Environment Variables:
   - `GEMINI_API_KEY` *(Required for query embeddings + Gemini LLM fallback)*
   - `GROQ_API_KEY` *(Required for fast Groq `openai/gpt-oss-120b` inference)*
   - `DEFAULT_LLM_PROVIDER=groq` *(Optional)*
3. Deploy. `next.config.ts` includes `outputFileTracingIncludes: { "/api/**": ["./data/e2m_knowledge.json"] }`, bundling the `2.2 MB` knowledge store into `/api/chat` and `/api/health`.

### Optional Cloud Scale (Supabase `pgvector` + Upstash Redis)
1. Run `supabase/schema.sql` in your Supabase SQL Editor to create `e2m_pages`, `e2m_chunks` (`vector(768)` HNSW index + `tsv` GIN index), and `hybrid_search_e2m` RRF RPC.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` to `.env.local` / Vercel. `lib/retrieval.ts` and `lib/cache.ts` switch automatically with zero code changes.

---

## 9. Interview Pitch & Technical Q&A Cheat Sheet

- **Q: Why Hybrid Search (Vector + BM25 + RRF) instead of pure Vector Search?**
  > Pure embeddings capture intent (*"affordable entry plan"*), while BM25 guarantees exact matches on prices (`$1,299`), hours (`30–35`), and platform names (`Shopify`, `GoHighLevel`). RRF merges rank lists cleanly without fragile score-scaling weights.

- **Q: How did you prevent the LLM from exceeding Groq's 8,000 TPM free-tier limit?**
  > I capped retrieval context to top `4` diverse chunks at `1,200` chars each (~1,200 context tokens per call), added response caching (`0–2 ms` hits), and implemented automatic failover to `gemini-2.5-flash`.

- **Q: How does conversation memory work when the user asks *"What if I also need Shopify?"*?**
  > `extractLeadProfile()` aggregates platforms, hours, and budget across all prior turns, `/api/chat` enriches the retrieval query with recent user turns + extracted signals, and the last 10 turns are supplied to the LLM.

- **Q: How do you measure and prevent hallucinations?**
  > Strict context-only system instructions + temperature `0.25` + `calculateGroundingScore()` verifying every numeric claim and sentence token overlap against retrieved chunks.

---

## Project Structure

```text
e2m-ai-sales-assistant/
├── app/
│   ├── page.tsx                  # Mirrored E2M site + floating bottom-right AI widget
│   ├── assistant/page.tsx        # Full 2-column chat + live Lead Qualification & RAG UI
│   └── api/
│       ├── chat/route.ts         # Hybrid RAG + lead extraction + LLM + caching endpoint
│       └── health/route.ts       # Knowledge base & provider health diagnostics
├── components/
│   ├── FloatingChatWidget.tsx    # Bottom-right animated chat widget
│   ├── ChatInterface.tsx         # Full-page assistant UI (/assistant)
│   ├── LeadSidebar.tsx           # Live lead score, plan matcher & RAG telemetry
│   ├── E2MLogo.tsx               # Official E2M SVG mark
│   └── MarkdownText.tsx          # XSS-safe markdown & auto-link renderer
├── lib/
│   ├── retrieval.ts              # Gemini 768d vector + BM25 + RRF + Supabase RPC
│   ├── salesEngine.ts            # Lead qualification, plan matcher, LLM failover & grounding
│   ├── cache.ts                  # Upstash Redis + in-memory TTL cache
│   └── types.ts                  # Shared TypeScript interfaces
├── scripts/
│   ├── crawl-e2m.ts              # Standalone crawler (+ optional WebHarvest hook)
│   ├── ingest-e2m.ts             # DOM/table extractor, deduplicator, chunker & embedder
│   └── verify-e2m.ts             # Automated E2E conversation, cache & grounding test suite
├── supabase/schema.sql           # Production pgvector + tsvector hybrid_search_e2m SQL
├── data/e2m_knowledge.json       # Crawled & indexed E2M knowledge base (59 pages, 552 chunks)
└── public/e2m-clone/             # WebHarvest visual mirror of e2msolutions.com (206 assets)
```

> **Disclaimer:** Unofficial prototype built for demonstration and educational purposes using publicly available website content from E2M Solutions.
