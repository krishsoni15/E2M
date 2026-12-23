import { NextRequest, NextResponse } from 'next/server';
import { buildCacheKey, getCachedValue, setCachedValue } from '@/lib/cache';
import { hybridSearchE2M } from '@/lib/retrieval';
import {
  calculateGroundingScore,
  extractLeadProfile,
  generateSalesReply,
  suggestFollowUpQuestions,
} from '@/lib/salesEngine';
import { ChatTurn, LLMProvider, SalesChatResponse } from '@/lib/types';

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const body = await req.json();
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    const history: ChatTurn[] = Array.isArray(body?.history)
      ? body.history
          .filter(
            (m: any) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string'
          )
          .slice(-12)
      : [];
    const preferredProvider: LLMProvider =
      body?.provider === 'gemini' || body?.provider === 'groq' ? body.provider : 'groq';

    if (!message) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }
    if (message.length > 2000) {
      return NextResponse.json({ error: 'Message exceeds 2000 character limit.' }, { status: 400 });
    }

    const leadProfile = extractLeadProfile(history, message);

    // Check Redis / TTL cache for identical conversation state + message + provider
    const cacheKey = buildCacheKey('chat', {
      message: message.toLowerCase(),
      historyTail: history.slice(-4).map((h) => `${h.role}:${h.content.toLowerCase()}`),
      preferredProvider,
    });
    const cached = await getCachedValue<SalesChatResponse>(cacheKey);
    if (cached) {
      return NextResponse.json({
        ...cached,
        grounding: {
          ...cached.grounding,
          cacheHit: true,
          latencyMs: Date.now() - start,
        },
      });
    }

    // Build context-aware retrieval query using conversation memory + extracted lead signals
    const recentUserContext = history
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content)
      .join(' ');
    const leadKeywords = [
      ...leadProfile.servicesNeeded,
      ...leadProfile.platforms,
      leadProfile.monthlyBudgetUsd ? 'pricing plans cost budget' : '',
      leadProfile.monthlyHours ? 'hours per month plans' : '',
    ]
      .filter(Boolean)
      .join(' ');
    const retrievalQuery = [message, recentUserContext, leadKeywords].filter(Boolean).join(' | ');

    const retrieval = await hybridSearchE2M(retrievalQuery, 4);
    const contextChunks = retrieval.chunks.map((c) => ({
      title: c.chunk.title,
      url: c.chunk.url,
      heading: c.chunk.heading,
      content: c.chunk.content.slice(0, 1200),
    }));

    const { reply, providerUsed } = await generateSalesReply({
      message,
      history,
      contextChunks,
      leadProfile,
      preferredProvider,
    });

    const groundingCheck = calculateGroundingScore(
      reply,
      contextChunks.map((c) => c.content)
    );

    const responsePayload: SalesChatResponse = {
      reply,
      citations: retrieval.citations,
      leadProfile,
      grounding: {
        score: groundingCheck.score,
        level: groundingCheck.level,
        retrievalMode: retrieval.mode,
        cacheHit: false,
        providerUsed,
        latencyMs: Date.now() - start,
      },
      suggestedFollowUps: suggestFollowUpQuestions(leadProfile, reply),
    };

    await setCachedValue(cacheKey, responsePayload, 1800);
    return NextResponse.json(responsePayload);
  } catch (err: any) {
    console.error('[API /chat] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to generate response.' },
      { status: 500 }
    );
  }
}

