'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ExternalLink,
  Maximize2,
  RotateCcw,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { E2MLogo } from './E2MLogo';
import { MarkdownText } from './MarkdownText';
import { ChatTurn, Citation, GroundingMeta, LeadProfile, SalesChatResponse } from '@/lib/types';

interface UIMessage extends ChatTurn {
  id: string;
  citations?: Citation[];
  grounding?: GroundingMeta;
  handoffRecommended?: boolean;
  suggestedFollowUps?: string[];
}

const GROWTH_CALL_URL = 'https://www.e2msolutions.com/book-a-growth-call';

const STARTER_CHIPS = [
  'I run a digital agency and need WordPress development.',
  'What white-label AI services do you offer?',
  'Compare Standard vs Pro pricing plans.',
];

function formatCompactPlan(plan: string): string {
  const m = plan.match(/^([^(]+)\(([^·)]+)/);
  if (m) return `${m[1].trim()} · ${m[2].trim()}`;
  return plan;
}

export function FloatingChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<'groq' | 'gemini'>('groq');
  const [leadProfile, setLeadProfile] = useState<LeadProfile | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, loading, isOpen]);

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
      if (!res.ok) throw new Error(data?.error || 'Request failed');

      const payload = data as SalesChatResponse;
      setLeadProfile(payload.leadProfile);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: payload.reply,
          citations: payload.citations,
          grounding: payload.grounding,
          handoffRecommended: payload.leadProfile.handoffRecommended,
          suggestedFollowUps: payload.suggestedFollowUps,
        },
      ]);
    } catch (err: any) {
      setError(err?.message || 'Unable to connect right now.');
    } finally {
      setLoading(false);
    }
  };

  const resetChat = () => {
    setMessages([]);
    setLeadProfile(null);
    setError(null);
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <div
      className={`fixed z-50 flex flex-col items-end font-sans ${
        isOpen
          ? 'inset-2 sm:inset-auto sm:right-5 sm:bottom-5 sm:gap-3'
          : 'right-3 bottom-3 sm:right-5 sm:bottom-5'
      }`}
    >
      {/* Responsive Chat Window: Full-fit clean sheet on mobile, 460px floating drawer on desktop */}
      {isOpen && (
        <div className="animate-widget-in flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#DCE0E8] bg-white/98 shadow-[0_24px_70px_rgba(10,16,32,0.28)] backdrop-blur-xl sm:h-[min(660px,calc(100dvh-96px))] sm:w-[min(460px,calc(100vw-40px))]">
          {/* E2M Signature Top Gradient Line */}
          <div className="h-[3px] w-full shrink-0 bg-gradient-to-r from-[#F35700] via-[#1638FB] to-[#F35700]" />

          {/* Clean Single-Line Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-[#14161B] via-[#1C1C1C] to-[#181E32] px-3.5 py-2.5 text-white sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 p-1 ring-1 ring-white/15 sm:h-9 sm:w-9 sm:p-1.5">
                <E2MLogo className="h-5 w-5 text-white sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="whitespace-nowrap text-[13.5px] font-bold leading-none tracking-tight sm:text-sm">
                    E2M Sales AI
                  </span>
                  <span className="whitespace-nowrap rounded-full border border-[#F35700]/40 bg-[#F35700]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FF9259] sm:px-2 sm:text-[9.5px]">
                    Prototype
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 truncate text-[10.5px] text-white/70 sm:text-[11px]">
                  <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
                  <span className="truncate">Unofficial Prototype · Hybrid RAG</span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                onClick={() => setProvider((p) => (p === 'groq' ? 'gemini' : 'groq'))}
                title="Switch LLM provider (Groq / Gemini)"
                className="mr-0.5 cursor-pointer rounded-md border border-white/15 bg-white/10 px-2 py-1 font-mono text-[10px] font-semibold text-white/90 transition hover:border-white/30 hover:bg-white/20 sm:text-[10.5px]"
              >
                {provider === 'groq' ? 'Groq' : 'Gemini'}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={resetChat}
                  title="Reset chat"
                  className="cursor-pointer rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <Link
                href="/assistant"
                title="Open full RAG & Lead Qualification view"
                className="cursor-pointer rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close chat"
                className="cursor-pointer rounded-lg p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Clean Lead Summary Strip */}
          {leadProfile && leadProfile.recommendedPlan && (
            <div className="animate-msg-in flex shrink-0 items-center justify-between gap-2 border-b border-[#E7EAF2] bg-gradient-to-r from-[#F4F6FF] to-[#FFF6F1] px-3.5 py-2 text-xs sm:px-4">
              <span className="truncate font-semibold text-[#1638FB]">
                Match: {formatCompactPlan(leadProfile.recommendedPlan)}
              </span>
              <a
                href={GROWTH_CALL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#F35700] px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#D94D00]"
              >
                <span>Growth Call</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain bg-[#F7F8FB] px-3 py-3.5 sm:space-y-4 sm:px-4 sm:py-4">
            {messages.length === 0 ? (
              <div className="animate-msg-in space-y-3">
                <div className="flex items-start gap-2 sm:gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1C1C1C] p-1 text-white shadow-2xs">
                    <E2MLogo className="h-5 w-5 text-white" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-[#E4E6EB] bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#2A2E37] shadow-2xs sm:px-4 sm:py-3">
                    Hi! I&apos;m E2M&apos;s AI Sales Assistant (unofficial prototype). Tell me what
                    services or platforms your agency needs, your monthly hours, and budget — I&apos;ll
                    match the right plan with verified links.
                  </div>
                </div>

                <div className="space-y-2 pl-9">
                  {STARTER_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => sendMessage(chip)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E4E6EB] bg-white px-3 py-2.5 text-left text-[12.5px] font-medium text-[#1C1C1C] shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1638FB]/50 hover:text-[#1638FB] hover:shadow-xs sm:px-3.5"
                    >
                      <span>{chip}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`animate-msg-in flex gap-2 sm:gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1C1C1C] p-1 text-white shadow-2xs">
                      <E2MLogo className="h-5 w-5 text-white" />
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-[13.5px] sm:max-w-[85%] sm:px-4 sm:py-3 ${
                      msg.role === 'user'
                        ? 'rounded-tr-sm bg-gradient-to-br from-[#1638FB] to-[#0D2AE0] text-white shadow-xs'
                        : 'rounded-tl-sm border border-[#E4E6EB] bg-white text-[#1C1C1C] shadow-2xs'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="leading-relaxed">{msg.content}</p>
                    ) : (
                      <>
                        <div className="[&_li]:text-[13.5px] [&_p]:text-[13.5px]">
                          <MarkdownText content={msg.content} />
                        </div>

                        {msg.grounding && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#666666]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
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
                          </div>
                        )}

                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#F0F2F5] pt-2">
                            {msg.citations.slice(0, 3).map((cite) => (
                              <a
                                key={cite.id}
                                href={cite.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-[#E4E6EB] bg-[#F8F9FB] px-2 py-0.5 text-[11px] font-medium text-[#333333] transition hover:border-[#1638FB] hover:text-[#1638FB]"
                              >
                                <span className="max-w-[160px] truncate">{cite.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}

                        {msg.handoffRecommended && (
                          <a
                            href={GROWTH_CALL_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#F35700] px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#D94D00]"
                          >
                            <span>Book a 30-Min Growth Call</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </>
                    )}
                  </div>

                  {msg.role === 'user' && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1638FB]/10 text-[#1638FB]">
                      <User className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="animate-msg-in flex items-center gap-2 pl-9 text-xs text-[#666666]">
                <span className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1638FB] [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#1638FB] [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#F35700]" />
                </span>
                <span>Searching E2M knowledge base...</span>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            )}
          </div>

          {/* Clean Wrapping Follow-up Chips */}
          {latestAssistant?.suggestedFollowUps &&
            latestAssistant.suggestedFollowUps.length > 0 &&
            !loading && (
              <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-[#ECEEF2] bg-white px-3 py-2 sm:px-3.5 sm:py-2.5">
                {latestAssistant.suggestedFollowUps.slice(0, 2).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="cursor-pointer rounded-full border border-[#E4E6EB] bg-[#F8F9FB] px-2.5 py-1 text-left text-[11px] font-medium text-[#333333] transition hover:border-[#1638FB] hover:bg-[#1638FB]/5 hover:text-[#1638FB] sm:px-3"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

          {/* Input (16px on mobile prevents iOS Safari auto-zoom) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="shrink-0 border-t border-[#E4E6EB] bg-white p-2.5 sm:p-3"
          >
            <div className="flex items-center gap-2 rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3 py-1.5 transition focus-within:border-[#1638FB] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#1638FB]/15 sm:px-3.5 sm:py-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about services, hours, or plans..."
                disabled={loading}
                className="min-w-0 flex-1 bg-transparent text-base text-[#1C1C1C] placeholder:text-[#8A909E] focus:outline-none sm:text-[13.5px]"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#1638FB] text-white transition hover:bg-[#0726D9] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom-Right Animated Launcher Button (hidden on mobile while full-screen sheet is open) */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close E2M AI Sales Assistant' : 'Open E2M AI Sales Assistant'}
        className={`group relative cursor-pointer items-center gap-2.5 rounded-full border-2 border-white bg-gradient-to-r from-[#14161B] via-[#1C1C1C] to-[#1E243B] px-3.5 py-2.5 text-white shadow-[0_14px_34px_rgba(0,0,0,0.38)] ring-1 ring-black/15 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.03] hover:border-[#F35700]/80 hover:shadow-[0_18px_40px_rgba(22,56,251,0.32)] sm:px-4 ${
          isOpen ? 'hidden sm:flex' : 'flex animate-launcher-float'
        }`}
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-[#1638FB] p-1 text-white shadow-inner transition-transform duration-200 group-hover:rotate-3">
          {isOpen ? (
            <X className="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
          ) : (
            <>
              <E2MLogo className="h-5 w-5 text-white" />
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F35700] opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-[#1C1C1C] bg-[#F35700]" />
              </span>
            </>
          )}
        </span>
        <div className="pr-0.5 text-left">
          <span className="block text-xs font-bold leading-tight tracking-wide">
            {isOpen ? 'Close AI Chat' : 'E2M AI Sales Chat'}
          </span>
          {!isOpen && (
            <span className="block text-[10px] font-medium text-white/75">
              Unofficial Prototype
            </span>
          )}
        </div>
        {!isOpen && (
          <Sparkles className="h-3.5 w-3.5 text-[#F35700] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-12" />
        )}
      </button>
    </div>
  );
}
