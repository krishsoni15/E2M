import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';

// Load .env.local if present
function loadEnvFile(envPath: string) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));

export interface E2MPageRecord {
  url: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  content: string;
}

export interface E2MChunkRecord {
  id: string;
  url: string;
  title: string;
  category: string;
  heading: string;
  content: string;
  tokenCount: number;
  embedding: number[];
}

const DEFAULT_CRAWL_DIR = '/home/krish/Desktop/Projects/webharvest/tmp/e2m-crawl';

function categorizeSlug(slug: string): string {
  if (slug === '' || slug === '/') return 'Overview';
  if (slug.includes('book-a-growth-call') || slug.includes('contact')) return 'Contact & Handoff';
  if (slug.includes('ai-') || slug.includes('chatgpt') || slug.includes('fractional-ai')) return 'AI Solutions';
  if (slug.includes('wordpress') || slug.includes('elementor') || slug.includes('gutenberg') || slug.includes('oxygen') || slug.includes('beaver') || slug.includes('figma')) return 'WordPress & Builders';
  if (slug.includes('shopify') || slug.includes('woocommerce') || slug.includes('bigcommerce') || slug.includes('ecommerce')) return 'eCommerce';
  if (slug.includes('webflow') || slug.includes('wix') || slug.includes('duda') || slug.includes('framer') || slug.includes('gohighlevel') || slug.includes('no-code') || slug.includes('web-design') || slug.includes('website-design')) return 'Web Design & Platforms';
  if (slug.includes('seo') || slug.includes('ppc') || slug.includes('ads') || slug.includes('marketing') || slug.includes('content') || slug.includes('copywriting') || slug.includes('video') || slug.includes('geo')) return 'Marketing, SEO & Content';
  if (slug.includes('about') || slug.includes('leadership') || slug.includes('testimonials') || slug.includes('careers') || slug.includes('life-at-e2m') || slug.includes('affiliate') || slug.includes('sell-your-agency')) return 'Company & Trust';
  if (slug.includes('blog') || slug.includes('guide')) return 'Insights & Guides';
  if (slug.includes('subscription')) return 'Pricing & Plans';
  return 'General';
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function cleanText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

const globalSeenParagraphs = new Set<string>();

function extractPageContent(html: string, canonicalUrl: string, slug: string): E2MPageRecord | null {
  const $ = cheerio.load(html);
  const rawTitle = cleanText($('title').text()) || slug || 'E2M Solutions';
  const title = rawTitle.replace(/\s*[-|]\s*E2M.*$/i, '').trim() || rawTitle;
  const description = cleanText($('meta[name="description"]').attr('content') || '');

  // Remove chrome & non-content elements
  $('header, footer, nav, script, style, noscript, svg, iframe, .hellobar, .cookie-banner, .info-icon i').remove();

  // Convert structured pricing/comparison tables into clear key-value markdown
  const tableBlocks: string[] = [];
  $('table').each((_, tbl) => {
    const rows: string[][] = [];
    $(tbl).find('tr').each((__, tr) => {
      const cells = $(tr).find('th, td').map((___, cell) => {
        const $c = $(cell);
        if ($c.find('.yes').length > 0) return 'Yes (Included)';
        if ($c.find('.no').length > 0) return 'No (Not included)';
        // strip tooltip bubbles if duplicated
        $c.find('.info-icon i').remove();
        return cleanText($c.text());
      }).get();
      if (cells.some(Boolean)) rows.push(cells);
    });

    if (rows.length > 0) {
      const headers = rows[0];
      const formattedRows = rows.slice(1).map((r) => {
        const feature = r[0] || 'Feature';
        const details = r.slice(1).map((val, idx) => `${headers[idx + 1] || `Plan ${idx + 1}`}: ${val || '—'}`).join(' | ');
        return `- ${feature}: ${details}`;
      });
      tableBlocks.push(`### Plans & Comparison Table (${headers.join(' | ')})\n${formattedRows.join('\n')}`);
    }
    $(tbl).replaceWith(`\n\n[PRICING_TABLE_${tableBlocks.length - 1}]\n\n`);
  });

  // Extract structured blocks in reading order
  const sections: string[] = [];
  if (description) sections.push(`Summary: ${description}`);

  const seenLines = new Set<string>();
  const root = $('main').length ? $('main') : $('body');

  root.find('h1, h2, h3, h4, p, li').each((_, el) => {
    const tag = el.tagName?.toLowerCase() || '';
    const txt = cleanText($(el).text());
    if (!txt || txt.length < 3) return;
    if (seenLines.has(txt)) return;
    seenLines.add(txt);

    // Deduplicate repeated boilerplate paragraphs across 25+ white-label pages
    if ((tag === 'p' || tag === 'li') && txt.length > 90) {
      const norm = txt.toLowerCase();
      if (globalSeenParagraphs.has(norm)) return;
      globalSeenParagraphs.add(norm);
    }

    if (tag === 'h1') sections.push(`\n# ${txt}`);
    else if (tag === 'h2') sections.push(`\n## ${txt}`);
    else if (tag === 'h3' || tag === 'h4') sections.push(`\n### ${txt}`);
    else if (tag === 'li') sections.push(`- ${txt}`);
    else sections.push(txt);
  });

  let combined = sections.join('\n');
  tableBlocks.forEach((tb, idx) => {
    combined = combined.replace(`[PRICING_TABLE_${idx}]`, tb);
  });
  // If tables weren't inside p/li tags, append any unplaced tables
  tableBlocks.forEach((tb, idx) => {
    if (!combined.includes(tb)) {
      combined += `\n\n${tb}`;
    }
  });

  const finalContent = combined.replace(/\n{3,}/g, '\n\n').trim();
  if (finalContent.length < 80) return null;

  return {
    url: canonicalUrl,
    slug,
    title,
    category: categorizeSlug(slug),
    description,
    content: finalContent,
  };
}

function chunkPage(page: E2MPageRecord, targetTokens = 600, overlapTokens = 70): Omit<E2MChunkRecord, 'embedding'>[] {
  const paragraphs = page.content.split(/\n\n+/);
  const chunks: Omit<E2MChunkRecord, 'embedding'>[] = [];
  let currentHeading = page.title;
  let currentText = '';
  let currentTokens = 0;

  const pushChunk = (text: string, heading: string) => {
    const cleaned = text.trim();
    if (cleaned.length < 40) return;
    const contextualContent = `Source Page: ${page.title} (${page.url})\nSection: ${heading}\n\n${cleaned}`;
    chunks.push({
      id: crypto.createHash('sha1').update(`${page.url}::${chunks.length}::${cleaned.slice(0, 64)}`).digest('hex').slice(0, 16),
      url: page.url,
      title: page.title,
      category: page.category,
      heading,
      content: contextualContent,
      tokenCount: estimateTokens(contextualContent),
    });
  };

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      currentHeading = headingMatch[1].trim();
    }

    const pTokens = estimateTokens(trimmed);
    if (pTokens > targetTokens * 1.4) {
      // Split oversized paragraph/table by lines
      const lines = trimmed.split('\n');
      for (const line of lines) {
        const lTokens = estimateTokens(line);
        if (currentTokens + lTokens > targetTokens && currentTokens > 0) {
          pushChunk(currentText, currentHeading);
          const overlapSlice = currentText.slice(-overlapTokens * 4);
          currentText = `${overlapSlice}\n${line}`;
          currentTokens = estimateTokens(currentText);
        } else {
          currentText += (currentText ? '\n' : '') + line;
          currentTokens = estimateTokens(currentText);
        }
      }
      continue;
    }

    if (currentTokens + pTokens > targetTokens && currentTokens > 0) {
      pushChunk(currentText, currentHeading);
      const overlapSlice = currentText.slice(-overlapTokens * 4);
      currentText = `${overlapSlice}\n\n${trimmed}`;
      currentTokens = estimateTokens(currentText);
    } else {
      currentText += (currentText ? '\n\n' : '') + trimmed;
      currentTokens = estimateTokens(currentText);
    }
  }

  if (currentText.trim()) {
    pushChunk(currentText, currentHeading);
  }

  return chunks;
}

async function batchEmbedGemini(chunks: Omit<E2MChunkRecord, 'embedding'>[], apiKey: string, maxEmbedCount: number): Promise<number[][]> {
  const MAX_BATCH_CHARS = 45000; // ~11k tokens per batch
  const allVectors: number[][] = chunks.map(() => []);
  const targetCount = Math.min(chunks.length, maxEmbedCount);
  let i = 0;

  while (i < targetCount) {
    const batchIndices: number[] = [];
    let batchChars = 0;
    while (i < targetCount && batchIndices.length < 30 && batchChars + chunks[i].content.length <= MAX_BATCH_CHARS) {
      batchIndices.push(i);
      batchChars += chunks[i].content.length;
      i++;
    }
    if (batchIndices.length === 0) {
      batchIndices.push(i);
      i++;
    }

    let attempt = 0;
    while (true) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: batchIndices.map((idx) => ({
              model: 'models/gemini-embedding-001',
              content: { parts: [{ text: chunks[idx].content.slice(0, 6000) }] },
              outputDimensionality: 768,
            })),
          }),
        }
      );

      if (res.status === 429 && attempt < 2) {
        attempt++;
        const errText = await res.text();
        const delayMatch = errText.match(/"retryDelay":\s*"(\d+)s"/);
        const waitSec = delayMatch ? Math.min(Number(delayMatch[1]) + 2, 65) : 35;
        console.log(`[Embed] Rate limit hit (429). Waiting ${waitSec}s before retry #${attempt}...`);
        await new Promise((r) => setTimeout(r, waitSec * 1000));
        continue;
      }

      if (!res.ok) {
        console.warn(`[Embed] Skipping remaining embeddings due to API response (${res.status}). BM25 hybrid fallback covers all chunks.`);
        return allVectors;
      }

      const data = await res.json();
      const embeddings = (data.embeddings || []).map((e: any) => e.values as number[]);
      embeddings.forEach((vec: number[], pos: number) => {
        allVectors[batchIndices[pos]] = vec;
      });
      console.log(`[Embed] Embedded ${i} / ${targetCount} priority chunks (total corpus: ${chunks.length})`);
      break;
    }

    if (i < targetCount) {
      await new Promise((r) => setTimeout(r, 25000));
    }
  }

  return allVectors;
}

function collectHtmlFiles(crawlDir: string): Array<{ filePath: string; slug: string; canonicalUrl: string }> {
  const files: Array<{ filePath: string; slug: string; canonicalUrl: string }> = [];
  const seenSlugs = new Set<string>();

  const rootIndex = path.join(crawlDir, 'index.html');
  if (fs.existsSync(rootIndex)) {
    seenSlugs.add('');
    files.push({ filePath: rootIndex, slug: '', canonicalUrl: 'https://www.e2msolutions.com/' });
  }

  const pagesDir = path.join(crawlDir, 'pages');
  if (!fs.existsSync(pagesDir)) return files;

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name === 'index.html') {
        const relDir = path.relative(pagesDir, path.dirname(full)).replace(/\\/g, '/');
        if (!relDir || relDir === '.' || seenSlugs.has(relDir)) continue;
        // Skip legal boilerplate & duplicate query snapshots to keep RAG sharp
        if (['privacy-policy', 'terms-of-service', 'cookie-policy'].includes(relDir)) continue;
        seenSlugs.add(relDir);
        files.push({
          filePath: full,
          slug: relDir,
          canonicalUrl: `https://www.e2msolutions.com/${relDir}`,
        });
      }
    }
  }

  walk(pagesDir);
  return files;
}

async function main() {
  const crawlDir = process.env.WEBHARVEST_CRAWL_DIR || DEFAULT_CRAWL_DIR;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    throw new Error('GEMINI_API_KEY is required in .env.local to build embeddings.');
  }

  console.log(`[Ingest] Reading WebHarvest crawl from: ${crawlDir}`);
  const htmlFiles = collectHtmlFiles(crawlDir);
  console.log(`[Ingest] Found ${htmlFiles.length} unique canonical HTML pages`);

  const pages: E2MPageRecord[] = [];
  const rawChunks: Omit<E2MChunkRecord, 'embedding'>[] = [];
  const seenChunkBodies = new Set<string>();

  for (const item of htmlFiles) {
    const html = fs.readFileSync(item.filePath, 'utf8');
    const extracted = extractPageContent(html, item.canonicalUrl, item.slug);
    if (!extracted) continue;
    pages.push(extracted);
    const pageChunks = chunkPage(extracted);
    for (const chunk of pageChunks) {
      const bodyOnly = chunk.content.split('\n\n').slice(1).join('\n\n').trim();
      const fp = crypto.createHash('sha1').update(bodyOnly.toLowerCase()).digest('hex');
      if (seenChunkBodies.has(fp)) continue;
      seenChunkBodies.add(fp);
      rawChunks.push(chunk);
    }
  }

  // Prioritize core sales/pricing/AI/WordPress/Shopify/Growth Call chunks for embedding first
  const priorityScore = (c: Omit<E2MChunkRecord, 'embedding'>) => {
    let s = 0;
    if (c.url === 'https://www.e2msolutions.com/') s += 100;
    if (/white-label-wordpress-development|white-label-shopify-development|white-label-ai-solutions|book-a-growth-call|white-label-seo|subscription/.test(c.url)) s += 80;
    if (/Plans & Comparison Table|\$\d+/.test(c.content)) s += 50;
    if (c.category === 'AI Solutions' || c.category === 'Contact & Handoff' || c.category === 'Pricing & Plans') s += 30;
    return s;
  };
  rawChunks.sort((a, b) => priorityScore(b) - priorityScore(a));

  const maxEmbedCount = process.argv.includes('--all') ? rawChunks.length : 45;
  console.log(`[Ingest] Extracted ${pages.length} pages -> ${rawChunks.length} semantic chunks (embedding top ${maxEmbedCount} priority chunks)`);

  const vectors = await batchEmbedGemini(rawChunks, geminiKey, maxEmbedCount);

  const chunks: E2MChunkRecord[] = rawChunks.map((c, idx) => ({
    ...c,
    embedding: vectors[idx],
  }));

  const outPath = path.resolve(process.cwd(), 'data', 'e2m_knowledge.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        sourceCrawlDir: crawlDir,
        pageCount: pages.length,
        chunkCount: chunks.length,
        pages: pages.map(({ url, slug, title, category, description }) => ({
          url,
          slug,
          title,
          category,
          description,
        })),
        chunks,
      },
      null,
      2
    )
  );
  console.log(`[Ingest] Saved knowledge base to ${outPath}`);
}

main().catch((err) => {
  console.error('[Ingest] Fatal error:', err);
  process.exit(1);
});
