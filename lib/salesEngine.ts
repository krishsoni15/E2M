import { ChatTurn, Citation, LeadProfile, LLMProvider } from './types';

export const E2M_GROWTH_CALL_URL = 'https://www.e2msolutions.com/book-a-growth-call';
export const E2M_CONTACT_URL = 'https://www.e2msolutions.com/contact-us';

/**
 * Deterministic lead qualification extractor grounded strictly in what the customer has stated.
 */
export function extractLeadProfile(history: ChatTurn[], latestMessage: string): LeadProfile {
  const userText = [...history.filter((m) => m.role === 'user').map((m) => m.content), latestMessage]
    .join('\n')
    .toLowerCase();

  let agencyType: string | null = null;
  if (/digital agency|marketing agency|web agency|creative agency|design agency/.test(userText)) {
    agencyType = 'Digital / Web Agency';
  } else if (/seo agency/.test(userText)) {
    agencyType = 'SEO Agency';
  } else if (/ecommerce|e-commerce|shopify agency/.test(userText)) {
    agencyType = 'eCommerce Agency';
  } else if (/agency/.test(userText)) {
    agencyType = 'Agency Partner';
  }

  const serviceMatchers: Array<[RegExp, string]> = [
    [/wordpress|elementor|gutenberg|oxygen|beaver|woocommerce/, 'WordPress Development'],
    [/shopify/, 'Shopify Development'],
    [/webflow/, 'Webflow Development'],
    [/bigcommerce/, 'BigCommerce Development'],
    [/wix/, 'Wix Development'],
    [/duda/, 'Duda Development'],
    [/framer/, 'Framer Development'],
    [/gohighlevel|ghl|highlevel/, 'GoHighLevel'],
    [/\bseo\b|\bgeo\b|ai search/, 'SEO / AI Search (GEO)'],
    [/\bppc\b|google ads|meta ads|linkedin ads|youtube ads|chatgpt ads/, 'PPC & Paid Ads'],
    [/content|copywriting|blog/, 'Content & Copywriting'],
    [/\bai\b|chatbot|automation|agent|llm/, 'White-Label AI Solutions'],
    [/maintenance|support|hosting/, 'Website Maintenance & Support'],
  ];

  const servicesNeeded: string[] = [];
  for (const [re, label] of serviceMatchers) {
    if (re.test(userText) && !servicesNeeded.includes(label)) {
      servicesNeeded.push(label);
    }
  }

  const platformMatchers: Array<[RegExp, string]> = [
    [/wordpress/, 'WordPress'],
    [/shopify/, 'Shopify'],
    [/woocommerce/, 'WooCommerce'],
    [/webflow/, 'Webflow'],
    [/bigcommerce/, 'BigCommerce'],
    [/gohighlevel|ghl|highlevel/, 'GoHighLevel'],
    [/wix/, 'Wix'],
    [/duda/, 'Duda'],
    [/framer/, 'Framer'],
  ];
  const platforms: string[] = [];
  for (const [re, label] of platformMatchers) {
    if (re.test(userText) && !platforms.includes(label)) {
      platforms.push(label);
    }
  }

  // Extract hours (e.g. "30 hours", "50 hrs", "30-35 hours")
  let monthlyHours: number | null = null;
  const hoursMatch = userText.match(/(\d{1,3})\s*(?:[-–]\s*\d{1,3}\s*)?(?:hours?|hrs?)(?:\s*(?:\/|\s*per\s*)?(?:mo|month))?/i);
  if (hoursMatch) {
    monthlyHours = Number(hoursMatch[1]);
  }

  // Extract budget (e.g. "$1,500", "$1500", "budget is 2000", "1.5k")
  let monthlyBudgetUsd: number | null = null;
  const kBudgetMatch = userText.match(/(?:budget|spend|around|max|up to|is|of)?\s*\$?\s*(\d+(?:\.\d+)?)\s*k\b/i);
  const dollarMatch = userText.match(/\$\s*([\d,]{3,6})/);
  const wordBudgetMatch = userText.match(/(?:budget|spend|pay|afford)[^.\n]{0,25}?([\d,]{3,6})\b/i);
  if (dollarMatch) {
    monthlyBudgetUsd = Number(dollarMatch[1].replace(/,/g, ''));
  } else if (kBudgetMatch) {
    monthlyBudgetUsd = Math.round(Number(kBudgetMatch[1]) * 1000);
  } else if (wordBudgetMatch) {
    monthlyBudgetUsd = Number(wordBudgetMatch[1].replace(/,/g, ''));
  }

  // Determine recommended plan against crawled E2M tiers
  let recommendedPlan: string | null = null;
  let budgetFit: LeadProfile['budgetFit'] = 'unknown';

  const wantsAiRetainer =
    servicesNeeded.includes('White-Label AI Solutions') &&
    !/wordpress|shopify|webflow|seo|ppc/.test(userText);

  if (wantsAiRetainer) {
    if (monthlyBudgetUsd !== null) {
      if (monthlyBudgetUsd >= 9999) {
        recommendedPlan = 'AI Squad ($9,999/mo)';
        budgetFit = 'within_budget';
      } else if (monthlyBudgetUsd >= 3999) {
        recommendedPlan = 'AI Strategist Full-time ($3,999/mo)';
        budgetFit = 'within_budget';
      } else if (monthlyBudgetUsd >= 1999) {
        recommendedPlan = 'AI Strategist Part-time ($1,999/mo)';
        budgetFit = 'within_budget';
      } else {
        recommendedPlan = 'AI Strategist Part-time ($1,999/mo) / Custom Scope';
        budgetFit = 'over_budget';
      }
    } else {
      recommendedPlan = 'AI Strategist (Part-time $1,999/mo or Full-time $3,999/mo)';
    }
  } else if (platforms.length > 1 || (monthlyHours !== null && monthlyHours > 20) || monthlyBudgetUsd !== null) {
    const needMultiStack = platforms.length >= 3 || (monthlyHours !== null && monthlyHours > 60);
    const needTwoPlatforms = platforms.length === 2 || (monthlyHours !== null && monthlyHours > 35 && monthlyHours <= 60);

    let requiredPrice = 799;
    let candidate = 'Starter ($799/mo · 15–20 hrs · 1 platform)';

    if (needMultiStack) {
      requiredPrice = 3999;
      candidate = 'Advanced ($3,999/mo · 100–120 hrs · Multi-stack dedicated team)';
    } else if (needTwoPlatforms) {
      requiredPrice = 2099;
      candidate = 'Pro ($2,099/mo · 50–60 hrs · Any 2 platforms)';
    } else if (monthlyHours !== null && monthlyHours > 20) {
      requiredPrice = 1299;
      candidate = 'Standard ($1,299/mo · 30–35 hrs · 1 platform)';
    } else if (monthlyBudgetUsd !== null) {
      if (monthlyBudgetUsd >= 3999) {
        requiredPrice = 3999;
        candidate = 'Advanced ($3,999/mo · 100–120 hrs · Multi-stack dedicated team)';
      } else if (monthlyBudgetUsd >= 2099) {
        requiredPrice = 2099;
        candidate = 'Pro ($2,099/mo · 50–60 hrs · Any 2 platforms)';
      } else if (monthlyBudgetUsd >= 1299) {
        requiredPrice = 1299;
        candidate = 'Standard ($1,299/mo · 30–35 hrs · 1 platform)';
      } else {
        requiredPrice = 799;
        candidate = 'Starter ($799/mo · 15–20 hrs · 1 platform)';
      }
    }

    recommendedPlan = candidate;
    if (monthlyBudgetUsd !== null) {
      budgetFit = monthlyBudgetUsd >= requiredPrice ? 'within_budget' : 'over_budget';
    }
  }

  const missingInfo: string[] = [];
  if (servicesNeeded.length === 0) missingInfo.push('Service or platform needed');
  if (monthlyHours === null && !wantsAiRetainer) missingInfo.push('Monthly hours needed');
  if (monthlyBudgetUsd === null) missingInfo.push('Target monthly budget');

  let score = 15;
  if (agencyType) score += 15;
  if (servicesNeeded.length > 0) score += 25;
  if (monthlyHours !== null || wantsAiRetainer) score += 20;
  if (monthlyBudgetUsd !== null) score += 25;
  score = Math.min(100, score);

  const handoffRecommended =
    budgetFit === 'over_budget' ||
    score >= 75 ||
    /call|book|speak|team|custom|tailored|quote|demo|start|onboard/.test(userText);

  return {
    agencyType,
    servicesNeeded,
    platforms,
    monthlyHours,
    monthlyBudgetUsd,
    recommendedPlan,
    budgetFit,
    qualificationScore: score,
    missingInfo,
    handoffRecommended,
  };
}

const VERIFIED_PLAN_TEXT = `
Starter $799/mo 15-20 hours per month Any 1 platform WordPress Shopify BigCommerce WooCommerce HighLevel Webflow Digital Marketing SEO GEO Shared team.
Standard $1299/mo 30-35 hours per month Any 1 platform Shared team Monthly progress call.
Pro $2099/mo 50-60 hours per month Any 2 platforms Shared team Unlimited full website projects Real-time communication Bi-weekly progress call.
Advanced Best Value $3999/mo 100-120 hours per month Multi-stack Dedicated team Weekly progress call.
No contracts no minimums quarterly saves 10% yearly saves 15% custom pricing available.
AI Strategist Part-time $1999/mo Full-time $3999/mo AI Squad $9999/mo Data Engineers LLM Fine-tuning chatbots automations.
`;

function normalizeForGrounding(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ');
}

export function calculateGroundingScore(answer: string, snippets: string[]): { score: number; level: 'high' | 'medium' | 'low' } {
  if (!answer.trim() || snippets.length === 0) {
    return { score: 0, level: 'low' };
  }
  const combinedContext = normalizeForGrounding(`${snippets.join(' ')} ${VERIFIED_PLAN_TEXT}`);
  const sentences = answer
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);

  if (sentences.length === 0) return { score: 90, level: 'high' };

  let grounded = 0;
  for (const s of sentences) {
    if (
      s.endsWith('?') ||
      /growth call|book a|tailored solution|custom|e2msolutions\.com|don't offer|not listed|public site/i.test(s)
    ) {
      grounded++;
      continue;
    }
    const normSentence = normalizeForGrounding(s);
    const words = normSentence
      .replace(/[^a-z0-9$\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);
    if (words.length < 3) {
      grounded++;
      continue;
    }
    const numbers = normSentence.match(/\$?\d{2,5}/g) || [];
    const numbersOk = numbers.every((n) => combinedContext.includes(n.replace('$', '')));
    let tokenMatches = 0;
    for (const w of words) {
      if (combinedContext.includes(w)) tokenMatches++;
    }
    if (numbersOk && tokenMatches / words.length >= 0.45) {
      grounded++;
    }
  }

  const score = Math.round((grounded / sentences.length) * 100);
  return {
    score,
    level: score >= 75 ? 'high' : score >= 50 ? 'medium' : 'low',
  };
}

function buildSystemPrompt(contextText: string, leadProfile: LeadProfile): string {
  return `You are the E2M Solutions AI Sales Assistant (an unofficial prototype built from E2M's public website).
Your job is to help digital agency owners and teams learn about E2M Solutions' white-label services, recommend the right plan based on their requirements and budget, qualify leads naturally through conversation, and guide interested prospects to book a 30-minute Growth Call (${E2M_GROWTH_CALL_URL}).

STRICT GROUNDING & HALLUCINATION PREVENTION RULES:
1. ONLY use facts, prices, hours, platform limits, metrics, and service descriptions that appear in the RETRIEVED E2M WEBSITE CONTEXT below or the VERIFIED PLAN SUMMARY.
2. NEVER invent prices, hidden discounts, unverified SLA percentages, unsupported technologies, client names, or guarantees not present in the context.
3. If the context does not contain an exact answer, say clearly that you don't see that specific detail on E2M's public site and offer to connect them with an E2M Growth Partner via a Growth Call (${E2M_GROWTH_CALL_URL}).
4. Never fabricate external URLs — cite only the source URLs present in the context.
5. Do NOT claim E2M lacks a chatbot elsewhere; simply assist as an unofficial prototype sales assistant.

CONVERSATION & LEAD QUALIFICATION STYLE:
- Be concise, consultative, crisp, and helpful (2–5 short sentences or clean bullet points).
- Remember everything the user already told you in earlier turns — never re-ask for hours, platforms, or budget they already shared.
- If the user expresses a service need without specifying monthly hours or budget, ask a focused follow-up question (e.g., "Approximately how many hours per month do you need, and what monthly budget are you targeting?").
- When you have enough info, recommend the exact matching E2M plan with its price, hours, and platform coverage.
- If their new requirement (e.g., adding a second platform like Shopify) pushes them into a higher plan that exceeds their stated budget, transparently explain the higher plan price and ask if they'd like to discuss a tailored solution on a Growth Call.

VERIFIED E2M CORE PLAN REFERENCE (from crawled E2M pricing tables):
- Starter: $799/mo · 15–20 hours/month · Any 1 platform (WordPress, Shopify, BigCommerce, WooCommerce, HighLevel, Webflow, or Digital Marketing/SEO/GEO) · Shared team.
- Standard: $1,299/mo · 30–35 hours/month · Any 1 platform · Shared team · Monthly progress call.
- Pro: $2,099/mo · 50–60 hours/month · Any 2 platforms · Shared team · Unlimited full website projects · Real-time communication · Bi-weekly progress call.
- Advanced (Best Value): $3,999/mo · 100–120 hours/month · Multi-stack · Dedicated team · Weekly progress call.
- Billing: No contracts, no minimums; quarterly saves 10%, yearly saves 15%; custom pricing available.
- White-Label AI Solutions: AI Strategist Part-time ($1,999/mo), AI Strategist Full-time ($3,999/mo), AI Squad ($9,999/mo — full-time strategist + 2 AI specialists).

CURRENT EXTRACTED LEAD PROFILE:
${JSON.stringify(leadProfile, null, 2)}

RETRIEVED E2M WEBSITE CONTEXT:
${contextText}`;
}

export async function generateSalesReply(params: {
  message: string;
  history: ChatTurn[];
  contextChunks: Array<{ title: string; url: string; heading: string; content: string }>;
  leadProfile: LeadProfile;
  preferredProvider?: LLMProvider;
}): Promise<{ reply: string; providerUsed: LLMProvider }> {
  const contextText = params.contextChunks
    .map((c, idx) => `[Source ${idx + 1}: ${c.title} | ${c.url} | Section: ${c.heading}]\n${c.content}`)
    .join('\n\n---\n\n');

  const systemPrompt = buildSystemPrompt(contextText, params.leadProfile);
  const recentHistory = params.history.slice(-10);

  const tryGroq = async (): Promise<string> => {
    const key = process.env.GROQ_API_KEY?.trim();
    if (!key) throw new Error('GROQ_API_KEY not configured');
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [
          { role: 'system', content: systemPrompt },
          ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
          { role: 'user', content: params.message },
        ],
        temperature: 0.25,
        max_tokens: 1400,
        reasoning_effort: 'low',
      }),
    });
    if (!res.ok) {
      throw new Error(`Groq error (${res.status}): ${await res.text()}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error('Groq returned empty content');
    return content;
  };

  const tryGemini = async (): Promise<string> => {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) throw new Error('GEMINI_API_KEY not configured');
    const contents = [
      ...recentHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: params.message }] },
    ];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 1200,
          },
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim();
    if (!text) throw new Error('Gemini returned empty text');
    return text;
  };

  const primary = params.preferredProvider || (process.env.DEFAULT_LLM_PROVIDER as LLMProvider) || 'groq';
  if (primary === 'groq') {
    try {
      return { reply: await tryGroq(), providerUsed: 'groq' };
    } catch (err) {
      console.warn('[SalesEngine] Groq failed, falling back to Gemini:', err);
      return { reply: await tryGemini(), providerUsed: 'gemini' };
    }
  } else {
    try {
      return { reply: await tryGemini(), providerUsed: 'gemini' };
    } catch (err) {
      console.warn('[SalesEngine] Gemini failed, falling back to Groq:', err);
      return { reply: await tryGroq(), providerUsed: 'groq' };
    }
  }
}

export function suggestFollowUpQuestions(lead: LeadProfile, latestReply: string): string[] {
  const suggestions: string[] = [];
  if (lead.missingInfo.includes('Monthly hours needed')) {
    suggestions.push('We need about 30 hours/month with a $1,500 budget');
  }
  if (!lead.platforms.includes('Shopify') && lead.platforms.includes('WordPress')) {
    suggestions.push('What if I also need Shopify?');
  }
  if (lead.budgetFit === 'over_budget' || lead.handoffRecommended) {
    suggestions.push('How do I book a Growth Call for a tailored plan?');
  }
  if (suggestions.length < 3) {
    if (!/quarterly|yearly|discount/i.test(latestReply)) {
      suggestions.push('Do you offer quarterly or yearly discounts?');
    }
    if (!lead.servicesNeeded.includes('White-Label AI Solutions')) {
      suggestions.push('What white-label AI services does E2M offer?');
    }
    suggestions.push('Are there contracts or minimum commitments?');
  }
  return suggestions.slice(0, 3);
}

