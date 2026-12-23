import path from 'node:path';
// Uses the local WebHarvest CrawlEngine to capture public E2M Solutions pages.
// Run via: npm run crawl
import { CrawlEngine } from '../../webharvest/lib/crawler/engine';

async function main() {
  const outputDir = process.env.WEBHARVEST_CRAWL_DIR || '/home/krish/Desktop/Projects/webharvest/tmp/e2m-crawl';
  const engine = new CrawlEngine({
    seedUrl: 'https://www.e2msolutions.com/',
    outputDir: path.resolve(outputDir),
    mode: 'fast',
    domainPolicy: 'same-origin',
    limits: {
      maxPages: 75,
      maxDepth: 2,
      maxAssets: 50,
      maxDuration: 90_000,
    },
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
    onLog: (msg, level) => console.log(`[WebHarvest:${level || 'info'}] ${msg}`),
  });

  const result = await engine.run();
  console.log('WebHarvest crawl complete:', result.status, result.counters);
}

main().catch((err) => {
  console.error('Crawl failed:', err);
  process.exit(1);
});
