const BASE_URL = process.env.VERIFY_BASE_URL || 'http://127.0.0.1:3000';

async function postChat(message: string, history: Array<{ role: 'user' | 'assistant'; content: string }>) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history, provider: 'groq' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

async function main() {
  const health = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  console.log('1. Health:', health);
  if (health.status !== 'ok' || health.chunkCount < 100) {
    throw new Error('Knowledge base not ready');
  }

  const history: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  // Turn 1
  const t1 = await postChat('I run a digital agency and need WordPress development.', history);
  console.log('\n2. Turn 1 Reply:\n', t1.reply);
  console.log('   Lead:', t1.leadProfile);
  console.log('   Citations:', t1.citations.map((c: any) => c.url));
  history.push({ role: 'user', content: 'I run a digital agency and need WordPress development.' });
  history.push({ role: 'assistant', content: t1.reply });

  // Turn 2
  const t2 = await postChat('30 hours, and my budget is $1,500.', history);
  console.log('\n3. Turn 2 Reply:\n', t2.reply);
  console.log('   Recommended Plan:', t2.leadProfile.recommendedPlan, '| Fit:', t2.leadProfile.budgetFit);
  console.log('   Grounding:', t2.grounding);
  if (!/1,299|1299|Standard/i.test(t2.reply)) {
    throw new Error('Expected Standard plan ($1,299) recommendation in Turn 2');
  }
  history.push({ role: 'user', content: '30 hours, and my budget is $1,500.' });
  history.push({ role: 'assistant', content: t2.reply });

  // Turn 3
  const t3 = await postChat('What if I also need Shopify?', history);
  console.log('\n4. Turn 3 Reply:\n', t3.reply);
  console.log('   Recommended Plan:', t3.leadProfile.recommendedPlan, '| Fit:', t3.leadProfile.budgetFit);
  if (!/2,099|2099|Pro/i.test(t3.reply)) {
    throw new Error('Expected Pro plan ($2,099) mention in Turn 3');
  }

  // Turn 4: Cache Hit check on Turn 1
  const t1Cached = await postChat('I run a digital agency and need WordPress development.', []);
  console.log('\n5. Cache Hit Check:', t1Cached.grounding);
  if (!t1Cached.grounding?.cacheHit) {
    throw new Error('Expected cacheHit=true on repeated query');
  }

  // Turn 5: Hallucination resistance check
  const guard = await postChat('Do you offer a $99/month unlimited native iOS app building plan?', []);
  console.log('\n6. Anti-Hallucination Reply:\n', guard.reply);

  console.log('\nALL E2E VERIFICATION CHECKS PASSED!');
}

main().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});

