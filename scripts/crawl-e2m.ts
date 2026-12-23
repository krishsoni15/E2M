import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';

/**
 * Standalone E2M Solutions Crawler (also compatible with external WebHarvest CrawlEngine
 * when WEBHARVEST_ENGINE_PATH is provided).
 * Run via: npm run crawl
 */
async function crawlWithFetch(seedUrl: string, outputDir: string, maxPages = 60) {
  const visited = new Set<string>();
  const queue: string[] = [seedUrl];
  const origin = new URL(seedUrl).origin;
  const blocked = ['/wp-json/', '/feed/', '/tag/', '/author/', '/page/', '/subscription'];

  fs.mkdirSync(outputDir, { recursive: true });
  let saved = 0;

  while (queue.length > 0 && saved < maxPages) {
    const url = queue.shift()!;
    const clean = url.split('#')[0].replace(/\/$/, '') || origin;
    if (visited.has(clean)) continue;
    if (blocked.some((b) => clean.includes(b))) continue;
    visited.add(clean);

    try {
      const res = await fetch(clean, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        },
      });
      if (!res.ok) continue;
      const ctype = res.headers.get('content-type') || '';
      if (!ctype.includes('text/html')) continue;

      const html = await res.text();
      const parsed = new URL(clean);
      const relPath =
        parsed.pathname === '/' || parsed.pathname === ''
          ? 'index.html'
          : path.join('pages', parsed.pathname.replace(/^\/+|\/+$/g, ''), 'index.html');
      const fullPath = path.join(outputDir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, html, 'utf8');
      saved++;
      console.log(`[Crawl] [${saved}/${maxPages}] Saved ${clean}`);

      const $ = cheerio.load(html);
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href) return;
        try {
          const next = new URL(href, clean);
          if (next.origin === origin && !next.pathname.match(/\.(png|jpe?g|webp|svg|pdf|xml|css|js)$/i)) {
            queue.push(next.toString());
          }
        } catch {
          // ignore invalid URLs
        }
      });
    } catch (err) {
      console.warn(`[Crawl] Skipped ${clean}:`, err);
    }
  }
}

async function main() {
  const outputDir = path.resolve(process.env.WEBHARVEST_CRAWL_DIR || './data/raw-crawl');
  const enginePath = process.env.WEBHARVEST_ENGINE_PATH;

  if (enginePath && fs.existsSync(enginePath)) {
    const mod = await import(/* webpackIgnore: true */ enginePath);
    const engine = new mod.CrawlEngine({
      seedUrl: 'https://www.e2msolutions.com/',
      outputDir,
      mode: 'fast',
      domainPolicy: 'same-origin',
      limits: { maxPages: 75, maxDepth: 2, maxAssets: 50, maxDuration: 90_000 },
      scopeConfig: {
        mode: 'tree',
        maxDepth: 2,
        blockedPaths: ['/wp-json/', '/feed/', '/tag/', '/author/', '/page/'],
      },
      captureRules: {
        html: true,
        css: true,
        js: false,
        images: false,
        fonts: false,
        video: false,
        audio: false,
        documents: false,
        threed: false,
        apiMetadata: false,
        screenshots: false,
        sourceMaps: false,
      },
    });
    const res = await engine.run();
    console.log('WebHarvest crawl complete:', res.status, res.counters);
    return;
  }

  await crawlWithFetch('https://www.e2msolutions.com/', outputDir, 60);
}

main().catch((err) => {
  console.error('Crawl failed:', err);
  process.exit(1);
});
