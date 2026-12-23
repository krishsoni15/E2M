import { NextResponse } from 'next/server';
import { getCacheBackendName } from '@/lib/cache';
import { getKnowledgeBase } from '@/lib/retrieval';

export async function GET() {
  try {
    const kb = getKnowledgeBase();
    return NextResponse.json({
      status: 'ok',
      generatedAt: kb.generatedAt,
      pageCount: kb.pageCount,
      chunkCount: kb.chunkCount,
      cacheBackend: getCacheBackendName(),
      supabaseConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ),
      providers: {
        groq: Boolean(process.env.GROQ_API_KEY),
        gemini: Boolean(process.env.GEMINI_API_KEY),
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { status: 'error', error: err?.message || 'Knowledge base unavailable' },
      { status: 500 }
    );
  }
}

