'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { E2MLogo } from './E2MLogo';
import { MarkdownText } from './MarkdownText';
import { LeadSidebar } from './LeadSidebar';
import {
  ChatTurn,
  Citation,
  GroundingMeta,
  LeadProfile,
  LLMProvider,
  SalesChatResponse,
} from '@/lib/types';

interface UIMessage extends ChatTurn {
  id: string;
  citations?: Citation[];
  grounding?: GroundingMeta;
  handoffRecommended?: boolean;
  suggestedFollowUps?: string[];
}

const GROWTH_CALL_URL = 'https://www.e2msolutions.com/book-a-growth-call';

const INITIAL_LEAD: LeadProfile = {
  agencyType: null,
  servicesNeeded: [],
  platforms: [],
  monthlyHours: null,
  monthlyBudgetUsd: null,
  recommendedPlan: null,
  budgetFit: 'unknown',
  qualificationScore: 0,
  missingInfo: ['Service or platform needed', 'Monthly hours needed', 'Target monthly budget'],
  handoffRecommended: false,
};

const STARTER_PROMPTS = [
  'I run a digital agency and need WordPress development.',
  'What white-label AI solutions and chatbots does E2M build?',
  'Compare Starter, Standard, Pro, and Advanced plans.',
  'How does E2M white-label SEO and AI Search (GEO) work?',
];

export function ChatInterface() {
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<LLMProvider>('groq');
  const [leadProfile, setLeadProfile] = useState<LeadProfile>(INITIAL_LEAD);
  const [lastGrounding, setLastGrounding] = useState<GroundingMeta | null>(null);
  const [kbStats, setKbStats] = useState<{
    pageCount: number;
    chunkCount: number;
    cacheBackend: string;
    supabaseConfigured: boolean;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d.status === 'ok') setKbStats(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading) return;

    setError(null);
    if (!textOverride) setInput('');

    const userMsg: UIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
    };

    const historyPayload: ChatTurn[] = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          provider,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Request failed');
      }

      const payload = data as SalesChatResponse;
      setLeadProfile(payload.leadProfile);
      setLastGrounding(payload.grounding);

      const assistantMsg: UIMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: payload.reply,
        citations: payload.citations,
        grounding: payload.grounding,
        handoffRecommended: payload.leadProfile.handoffRecommended,
        suggestedFollowUps: payload.suggestedFollowUps,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach assistant right now.');
    } finally {
      setLoading(false);
    }
  };

  const resetChat = () => {
    setMessages([]);
    setLeadProfile(INITIAL_LEAD);
    setLastGrounding(null);
    setError(null);
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-[#F7F8FA]">
      {/* E2M Branded Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#E4E6EB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            {/* Official E2M Mark */}
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1C1C1C] p-1.5 text-white shadow-xs">
              <E2MLogo className="h-6 w-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight text-[#1C1C1C] sm:text-base">
                  E2M AI Sales Assistant
                </h1>
                <span className="whitespace-nowrap rounded-full border border-[#F35700]/30 bg-[#F35700]/10 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#F35700] sm:text-[10px]">
                  Unofficial Prototype
                </span>
              </div>
              <p className="truncate text-[11px] text-[#666666] sm:text-xs">
                Grounded on E2M&apos;s public website via WebHarvest + Hybrid RAG
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:gap-2.5">
            {/* Provider Switcher */}
            <div className="flex items-center rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-0.5">
              <button
                type="button"
                onClick={() => setProvider('groq')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition sm:text-xs ${
                  provider === 'groq'
                    ? 'bg-white text-[#1C1C1C] shadow-xs'
                    : 'text-[#666666] hover:text-[#1C1C1C]'
                }`}
              >
                Groq Fast
              </button>
              <button
                type="button"
                onClick={() => setProvider('gemini')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition sm:text-xs ${
                  provider === 'gemini'
                    ? 'bg-white text-[#1C1C1C] shadow-xs'
                    : 'text-[#666666] hover:text-[#1C1C1C]'
                }`}
              >
                Gemini 2.5
              </button>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={resetChat}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E4E6EB] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#333333] transition hover:bg-[#F7F8FA] sm:px-3 sm:py-2 sm:text-xs"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>New Chat</span>
              </button>
            )}

            <a
              href={GROWTH_CALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#F35700] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#D94D00] sm:px-3.5 sm:py-2 sm:text-xs"
            >
              <span>Book a Growth Call</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-[1fr_340px]">
        {/* Chat Column */}
        <section className="flex h-[68dvh] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-[#E4E6EB] bg-white shadow-xs lg:h-[calc(100vh-124px)]">
          {/* Messages Scroll Area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-4">
                <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#1638FB]/20 bg-[#1638FB]/5 px-3 py-1 text-xs font-semibold text-[#1638FB]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>White-Label Partner Advisor · Black Label Standard</span>
                </div>

                <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-[#1C1C1C] sm:text-3xl">
                  Find the right E2M white-label plan for your agency.
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#555B66]">
                  Ask about WordPress, Shopify, Webflow, SEO/GEO, PPC, or White-Label AI Solutions.
                  Every answer is grounded in crawled E2M pages with source citations, budget-aware
                  plan matching, and instant Growth Call handoff.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="group flex items-start justify-between gap-2 rounded-xl border border-[#E4E6EB] bg-[#FAFBFD] p-3.5 text-left transition hover:border-[#1638FB]/50 hover:bg-[#1638FB]/[0.03]"
                    >
                      <span className="text-[13px] font-medium leading-snug text-[#1C1C1C]">
                        {prompt}
                      </span>
                      <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-[#8A909E] transition group-hover:text-[#1638FB]" />
                    </button>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-[#F1F3F6] pt-4 text-xs text-[#666666]">
                  <span className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    1100+ Agencies Served
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    14+ Years · No Contracts
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Source-Cited Anti-Hallucination RAG
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1C1C1C] p-1.5 text-white">
                        <E2MLogo className="h-5 w-5 text-white" />
                      </div>
                    )}

                    <div
                      className={`max-w-[90%] break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 sm:max-w-[78%] sm:px-4 sm:py-3 ${
                        msg.role === 'user'
                          ? 'rounded-tr-sm bg-[#1638FB] text-white shadow-xs'
                          : 'border border-[#E4E6EB] bg-[#FAFBFD] text-[#1C1C1C]'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-[14.5px] leading-relaxed">{msg.content}</p>
                      ) : (
                        <>
                          <MarkdownText content={msg.content} />

                          {/* Grounding & Telemetry Footer */}
                          {msg.grounding && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#ECEEF2] pt-2.5 text-[11px] text-[#666666]">
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono font-semibold ${
                                  msg.grounding.level === 'high'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                Grounded {msg.grounding.score}%
                              </span>
                              <span className="font-mono">
                                {msg.grounding.providerUsed === 'groq' ? 'Groq' : 'Gemini'} ·{' '}
                                {msg.grounding.latencyMs}ms
                              </span>
                              {msg.grounding.cacheHit && (
                                <span className="rounded-md bg-[#1638FB]/10 px-1.5 py-0.5 font-mono font-semibold text-[#1638FB]">
                                  Cache Hit
                                </span>
                              )}
                            </div>
                          )}

                          {/* Source Citations */}
                          {msg.citations && msg.citations.length > 0 && (
                            <div className="mt-2.5">
                              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
                                Verified E2M Sources
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {msg.citations.slice(0, 4).map((cite) => (
                                  <a
                                    key={cite.id}
                                    href={cite.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={cite.snippet}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4E6EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#333333] transition hover:border-[#1638FB]/50 hover:text-[#1638FB]"
                                  >
                                    <span className="max-w-[190px] truncate">{cite.title}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Human Handoff Banner */}
                          {msg.handoffRecommended && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F35700]/25 bg-[#FFF6F0] px-3 py-2.5">
                              <div className="text-xs text-[#333333]">
                                <span className="font-bold text-[#1C1C1C]">
                                  Ready for a tailored white-label scope?
                                </span>{' '}
                                Connect directly with an E2M Growth Partner.
                              </div>
                              <a
                                href={GROWTH_CALL_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F35700] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#D94D00]"
                              >
                                <span>Book Growth Call</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {msg.role === 'user' && (
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1638FB]/10 text-[#1638FB]">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#1C1C1C] p-1.5 text-white">
                      <E2MLogo className="h-5 w-5 text-white" />
                    </div>
                    <div className="rounded-2xl border border-[#E4E6EB] bg-[#FAFBFD] px-4 py-3">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#666666]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#1638FB]" />
                        <span>Searching E2M knowledge base &amp; verifying plan fit...</span>
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Suggested Follow-Ups */}
          {latestAssistant?.suggestedFollowUps &&
            latestAssistant.suggestedFollowUps.length > 0 &&
            !loading && (
              <div className="flex flex-wrap gap-1.5 border-t border-[#F1F3F6] bg-[#FAFBFD] px-4 py-2.5 sm:px-6">
                {latestAssistant.suggestedFollowUps.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="rounded-full border border-[#E4E6EB] bg-white px-3 py-1 text-xs font-medium text-[#333333] transition hover:border-[#1638FB] hover:text-[#1638FB]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="border-t border-[#E4E6EB] bg-white p-3 sm:px-5 sm:py-4"
          >
            <div className="flex items-center gap-2 rounded-xl border border-[#D8DCE3] bg-[#F9FAFB] px-3 py-2 focus-within:border-[#1638FB] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1638FB]/15">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about E2M services, hours, pricing plans, or AI solutions..."
                disabled={loading}
                className="min-w-0 flex-1 bg-transparent text-base text-[#1C1C1C] placeholder:text-[#8A909E] focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1638FB] px-4 text-xs font-bold text-white transition hover:bg-[#0726D9] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Send</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-[#8A909E]">
              Unofficial prototype built for demo purposes using publicly available E2M Solutions website content.
            </p>
          </form>
        </section>

        {/* Right Lead Qualification & Architecture Panel */}
        <LeadSidebar
          leadProfile={leadProfile}
          lastGrounding={lastGrounding}
          kbStats={kbStats}
          growthCallUrl={GROWTH_CALL_URL}
        />
      </main>
    </div>
  );
}

