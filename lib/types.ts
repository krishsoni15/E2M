export type LLMProvider = 'groq' | 'gemini';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface Citation {
  id: string;
  title: string;
  url: string;
  heading: string;
  category: string;
  snippet: string;
  score: number;
}

export interface LeadProfile {
  agencyType: string | null;
  servicesNeeded: string[];
  platforms: string[];
  monthlyHours: number | null;
  monthlyBudgetUsd: number | null;
  recommendedPlan: string | null;
  budgetFit: 'within_budget' | 'over_budget' | 'custom_needed' | 'unknown';
  qualificationScore: number; // 0-100
  missingInfo: string[];
  handoffRecommended: boolean;
}

export interface GroundingMeta {
  score: number;
  level: 'high' | 'medium' | 'low';
  retrievalMode: 'supabase-pgvector-hybrid' | 'local-hybrid-vector-bm25' | 'lexical-fallback';
  cacheHit: boolean;
  providerUsed: LLMProvider;
  latencyMs: number;
}

export interface SalesChatResponse {
  reply: string;
  citations: Citation[];
  leadProfile: LeadProfile;
  grounding: GroundingMeta;
  suggestedFollowUps: string[];
}

