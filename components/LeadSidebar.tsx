'use client';

import React from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  DollarSign,
  Layers,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { GroundingMeta, LeadProfile } from '@/lib/types';

interface LeadSidebarProps {
  leadProfile: LeadProfile;
  lastGrounding: GroundingMeta | null;
  kbStats: {
    pageCount: number;
    chunkCount: number;
    cacheBackend: string;
    supabaseConfigured: boolean;
  } | null;
  growthCallUrl: string;
}

export function LeadSidebar({
  leadProfile,
  lastGrounding,
  kbStats,
  growthCallUrl,
}: LeadSidebarProps) {
  const fitBadge =
    leadProfile.budgetFit === 'within_budget'
      ? {
          label: 'Within Budget',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        }
      : leadProfile.budgetFit === 'over_budget'
      ? {
          label: 'Exceeds Budget · Custom Call',
          cls: 'bg-amber-50 text-amber-800 border-amber-200',
        }
      : {
          label: 'Qualifying Fit',
          cls: 'bg-slate-100 text-slate-600 border-slate-200',
        };

  return (
    <aside className="flex flex-col gap-4">
      {/* Live Lead Qualification Card */}
      <div className="rounded-2xl border border-[#E4E6EB] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1638FB]/10 text-[#1638FB]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#1C1C1C]">Lead Qualification</h2>
              <p className="text-[11px] text-[#666666]">Extracted live from chat</p>
            </div>
          </div>
          <span className="rounded-full bg-[#1638FB]/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#1638FB]">
            {leadProfile.qualificationScore}%
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EEF0F4]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1638FB] to-[#F35700] transition-all duration-500"
            style={{ width: `${leadProfile.qualificationScore}%` }}
          />
        </div>

        {/* Extracted Signals */}
        <div className="mt-4 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2 border-b border-[#F1F3F6] pb-2">
            <span className="flex items-center gap-1.5 text-[#666666]">
              <Building2 className="h-3.5 w-3.5 text-[#8A909E]" />
              Agency Type
            </span>
            <span className="text-right font-semibold text-[#1C1C1C]">
              {leadProfile.agencyType || 'Not specified yet'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 border-b border-[#F1F3F6] pb-2">
            <span className="flex items-center gap-1.5 text-[#666666]">
              <Layers className="h-3.5 w-3.5 text-[#8A909E]" />
              Platforms
            </span>
            <span className="max-w-[160px] text-right font-semibold text-[#1C1C1C]">
              {leadProfile.platforms.length > 0
                ? leadProfile.platforms.join(', ')
                : leadProfile.servicesNeeded.length > 0
                ? leadProfile.servicesNeeded.join(', ')
                : 'Discovering...'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 border-b border-[#F1F3F6] pb-2">
            <span className="flex items-center gap-1.5 text-[#666666]">
              <Clock className="h-3.5 w-3.5 text-[#8A909E]" />
              Monthly Hours
            </span>
            <span className="font-semibold text-[#1C1C1C]">
              {leadProfile.monthlyHours !== null ? `${leadProfile.monthlyHours} hrs/mo` : '—'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[#666666]">
              <DollarSign className="h-3.5 w-3.5 text-[#8A909E]" />
              Target Budget
            </span>
            <span className="font-semibold text-[#1C1C1C]">
              {leadProfile.monthlyBudgetUsd !== null
                ? `$${leadProfile.monthlyBudgetUsd.toLocaleString()}/mo`
                : '—'}
            </span>
          </div>
        </div>

        {/* Plan Recommendation Box */}
        <div className="mt-4 rounded-xl border border-[#E4E6EB] bg-[#F8F9FC] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#666666]">
              Recommended Plan
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${fitBadge.cls}`}>
              {fitBadge.label}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-bold text-[#1C1C1C]">
            {leadProfile.recommendedPlan || 'Share hours & platform to match a plan'}
          </p>
          {leadProfile.missingInfo.length > 0 && (
            <p className="mt-1.5 text-[11px] text-[#666666]">
              Next to confirm: {leadProfile.missingInfo.join(' · ')}
            </p>
          )}
        </div>

        {/* Growth Call Handoff CTA */}
        <a
          href={growthCallUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
            leadProfile.handoffRecommended
              ? 'bg-[#F35700] text-white shadow-sm hover:bg-[#D94D00]'
              : 'bg-[#1C1C1C] text-white hover:bg-black'
          }`}
        >
          <span>Book a 30-Min Growth Call</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
        <p className="mt-2 text-center text-[11px] text-[#666666]">
          No contracts · No minimums · Quarterly 10% / Yearly 15% off
        </p>
      </div>

      {/* RAG & Grounding Telemetry Card */}
      <div className="rounded-2xl border border-[#E4E6EB] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1C1C1C]">
          <ShieldCheck className="h-4 w-4 text-[#1638FB]" />
          <span>RAG Pipeline Telemetry</span>
        </div>

        <div className="mt-3 space-y-2 text-[11.5px] text-[#555B66]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-[#1638FB]" />
              WebHarvest Corpus
            </span>
            <span className="font-mono font-semibold text-[#1C1C1C]">
              {kbStats ? `${kbStats.pageCount} pages · ${kbStats.chunkCount} chunks` : 'Loading...'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[#1638FB]" />
              Retrieval Mode
            </span>
            <span className="font-mono font-medium text-[#1C1C1C]">
              {lastGrounding?.retrievalMode === 'supabase-pgvector-hybrid'
                ? 'Supabase pgvector + BM25'
                : 'Hybrid Vector + BM25 RRF'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-[#F35700]" />
              Cache Layer
            </span>
            <span className="font-mono font-medium text-[#1C1C1C]">
              {lastGrounding
                ? lastGrounding.cacheHit
                  ? `HIT (${lastGrounding.latencyMs}ms)`
                  : `MISS (${lastGrounding.latencyMs}ms)`
                : kbStats?.cacheBackend === 'upstash-redis'
                ? 'Upstash Redis Ready'
                : 'Redis / TTL Cache'}
            </span>
          </div>

          {lastGrounding && (
            <div className="flex items-center justify-between pt-1">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Grounding Score
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  lastGrounding.level === 'high'
                    ? 'bg-emerald-50 text-emerald-700'
                    : lastGrounding.level === 'medium'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {lastGrounding.score}% ({lastGrounding.level})
              </span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

