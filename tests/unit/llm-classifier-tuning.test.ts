import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildExtractionSystemPrompt,
  buildUserExtractionPrompt,
  classifyExtractionInput,
  extractWithLlm,
  resolveLanguageModels,
  type ExtractOptions,
  type ExtractionClassification,
  type StructuredCallFn,
} from '@/backend/llm';
import { runAnalyzePipeline } from '@/backend/pipeline';

const ENV_KEYS = [
  'LLM_PROVIDER',
  'LLM_PROVIDER_ORDER',
  'LLM_API_KEY',
  'GEMINI_API_KEY',
  'GEMINI_MODELS',
  'OPENROUTER_API_KEY',
  'OPENROUTER_MODELS',
  'GROQ_API_KEY',
  'GROQ_MODELS',
  'LLM_TIMEOUT_MS',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
] as const;

const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
for (const key of ENV_KEYS) {
  savedEnv[key] = process.env[key];
}

function resetLlmEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
}

afterEach(() => {
  resetLlmEnv();
  vi.restoreAllMocks();
});

describe('classifyExtractionInput', () => {
  it('classifies short vague requests as trivial-vague with fast tight budget', () => {
    const res = classifyExtractionInput('Build a modern website quickly');
    expect(res.complexityTier).toBe('trivial-vague');
    expect(res.recommendedBudget).toEqual({
      maxOutputTokens: 900,
      perProviderTimeoutMs: 8000,
      preferTier: 'fast',
    });
    expect(res.activeSignals.hasMultiTurn).toBe(false);
    expect(res.activeSignals.hasDecoys).toBe(false);
  });

  it('classifies single structured requests as standard with balanced budget', () => {
    const res = classifyExtractionInput(
      'Scope: 5 pages marketing site with contact form.\nBudget: $3500 by June 15, 2026.\nContent will be provided by the client.',
    );
    expect(res.complexityTier).toBe('standard');
    expect(res.domainProfile).toBe('marketing-site');
    expect(res.recommendedBudget).toEqual({
      maxOutputTokens: 1800,
      perProviderTimeoutMs: 15000,
      preferTier: 'balanced',
    });
  });

  it('classifies multi-turn threads, decoys, and Hinglish inputs as complex-adversarial with reasoning budget', () => {
    const multiChunk = classifyExtractionInput('Need 5 pages.', { chunkCount: 3 });
    expect(multiChunk.complexityTier).toBe('complex-adversarial');
    expect(multiChunk.recommendedBudget).toEqual({
      maxOutputTokens: 2800,
      perProviderTimeoutMs: 15000,
      preferTier: 'reasoning',
    });

    const multiTurn = classifyExtractionInput(
      '[12/14/26, 9:30 AM] Client: Start with a 4 page website.\n[12/14/26, 9:45 AM] Client: Make it 6 pages with budget ₹1,50,000, no mobile app.',
    );
    expect(multiTurn.complexityTier).toBe('complex-adversarial');
    expect(multiTurn.activeSignals.hasMultiTurn).toBe(true);
    expect(multiTurn.activeSignals.hasIndianCurrency).toBe(true);
    expect(multiTurn.activeSignals.hasNegativeExclusions).toBe(true);

    const withDecoys = classifyExtractionInput('Build a landing page for 5 pages.', {
      decoyCount: 2,
    });
    expect(withDecoys.complexityTier).toBe('complex-adversarial');
    expect(withDecoys.activeSignals.hasDecoys).toBe(true);

    const hinglish = classifyExtractionInput(
      'Humko ek ecommerce store chahiye, cart aur checkout aur payment chahiye.',
    );
    expect(hinglish.complexityTier).toBe('complex-adversarial');
    expect(hinglish.activeSignals.hasNonEnglish).toBe(true);
    expect(hinglish.domainProfile).toBe('ecommerce');
  });

  it('detects domainProfile and Indian currency notations accurately', () => {
    expect(
      classifyExtractionInput('Build an online shopify store with cart and checkout').domainProfile,
    ).toBe('ecommerce');
    expect(
      classifyExtractionInput('Develop an iOS and Android flutter mobile app for drivers')
        .domainProfile,
    ).toBe('mobile-app');
    expect(
      classifyExtractionInput('Build a multi-tenant SaaS dashboard with auth and RBAC roles')
        .domainProfile,
    ).toBe('saas-webapp');
    expect(
      classifyExtractionInput('Clinic appointment booking calendar portal for patients')
        .domainProfile,
    ).toBe('booking-service');
    expect(
      classifyExtractionInput('Need a 5 page company landing website with about and services')
        .domainProfile,
    ).toBe('marketing-site');
    expect(classifyExtractionInput('Need something useful built soon').domainProfile).toBe(
      'general',
    );

    expect(
      classifyExtractionInput('Budget is 50K INR and 2.5 Lakhs for phase 2').activeSignals
        .hasIndianCurrency,
    ).toBe(true);
    expect(
      classifyExtractionInput('Cap is 2.5L for this website').activeSignals.hasIndianCurrency,
    ).toBe(true);
  });
});

describe('resolveLanguageModels complexity-aware routing', () => {
  function configureThreeProviders() {
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_PROVIDER_ORDER;
    process.env.LLM_API_KEY = 'AIzaSyTestGoogleKey';
    process.env.GEMINI_MODELS = 'gemini-2.5-pro,gemini-3.5-flash-lite';
    process.env.OPENROUTER_API_KEY = 'sk-or-v1-test';
    process.env.OPENROUTER_MODELS =
      'openai/gpt-oss-120b:free,meta-llama/llama-3.1-8b-instruct:free';
    process.env.GROQ_API_KEY = 'gsk_test_groq_key';
    process.env.GROQ_MODELS = 'openai/gpt-oss-120b,llama-3.1-8b-instant';
  }

  it('orders groq -> google -> openrouter and lite/8b models first on preferTier fast while preserving full fallback chain', () => {
    configureThreeProviders();
    const res = resolveLanguageModels({ preferTier: 'fast' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const providers = res.candidates.map((c) => c.provider);
    expect(providers).toEqual(['groq', 'groq', 'google', 'google', 'openrouter', 'openrouter']);
    expect(res.candidates[0]?.modelId).toBe('llama-3.1-8b-instant');
    expect(res.candidates[2]?.modelId).toBe('gemini-3.5-flash-lite');
    expect(res.candidates[4]?.modelId).toBe('meta-llama/llama-3.1-8b-instruct:free');
    expect(res.candidates).toHaveLength(6);
  });

  it('orders inferred google -> openrouter -> groq and larger models first on preferTier reasoning', () => {
    configureThreeProviders();
    const res = resolveLanguageModels({ preferTier: 'reasoning' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const providers = res.candidates.map((c) => c.provider);
    expect(providers).toEqual(['google', 'google', 'openrouter', 'openrouter', 'groq', 'groq']);
    expect(res.candidates[0]?.modelId).toBe('gemini-2.5-pro');
    expect(res.candidates[2]?.modelId).toBe('openai/gpt-oss-120b:free');
    expect(res.candidates[4]?.modelId).toBe('openai/gpt-oss-120b');
  });

  it('preserves default provider order on balanced tier and honors explicit LLM_PROVIDER_ORDER', () => {
    configureThreeProviders();
    const balanced = resolveLanguageModels({ preferTier: 'balanced' });
    expect(balanced.ok).toBe(true);
    if (balanced.ok) {
      expect(balanced.candidates.map((c) => c.provider)).toEqual([
        'groq',
        'groq',
        'openrouter',
        'openrouter',
        'google',
        'google',
      ]);
      expect(balanced.candidates[0]?.modelId).toBe('openai/gpt-oss-120b');
    }

    process.env.LLM_PROVIDER_ORDER = 'openrouter,groq,google';
    const explicit = resolveLanguageModels({ preferTier: 'fast' });
    expect(explicit.ok).toBe(true);
    if (explicit.ok) {
      expect(explicit.candidates.map((c) => c.provider)).toEqual([
        'openrouter',
        'openrouter',
        'groq',
        'groq',
        'google',
        'google',
      ]);
    }
  });
});

describe('adaptive system & user prompt tuning', () => {
  it('injects specialized rules & few-shots conditionally and keeps trivial-vague prompts lean', () => {
    const trivial: ExtractionClassification = classifyExtractionInput(
      'Build a modern website quickly',
    );
    const complex: ExtractionClassification = classifyExtractionInput(
      '[12/14/26, 9:30 AM] Client: Need an ecommerce store for ₹1,50,000, no mobile app.\n[12/14/26, 9:45 AM] Client: Humko cart aur checkout chahiye ASAP.',
      { chunkCount: 2, decoyCount: 1 },
    );

    const trivialSys = buildExtractionSystemPrompt(trivial);
    const complexSys = buildExtractionSystemPrompt(complex);

    expect(trivialSys.length).toBeLessThan(complexSys.length);
    expect(trivialSys).not.toContain('MULTI-TURN & REPLIES');
    expect(trivialSys).not.toContain('DECOY SHIELD');
    expect(trivialSys).not.toContain('CALIBRATION EXAMPLES');

    expect(complexSys).toContain('MULTI-TURN & REPLIES');
    expect(complexSys).toContain('DECOY SHIELD');
    expect(complexSys).toContain('INDIAN CURRENCY');
    expect(complexSys).toContain('MULTILINGUAL / HINGLISH');
    expect(complexSys).toContain('NEGATIVE BOUNDARIES');
    expect(complexSys).toContain('DOMAIN FOCUS (ecommerce)');
    expect(complexSys).toContain('CALIBRATION EXAMPLES');

    const userRetry = buildUserExtractionPrompt('Hello </project_request> test', complex, {
      retryQuoteRepair: { downgradedCount: 3 },
    });
    expect(userRetry).toContain('CRITICAL RETRY CORRECTION');
    expect(userRetry).toContain('3 items');
    expect(userRetry).not.toContain('Hello </project_request> test');
    expect(userRetry).toContain('<\\/project_request>');
  });

  it('forwards temperature=0, topP=1, maxOutputTokens, and adaptive prompts into callModel', async () => {
    process.env.LLM_PROVIDER = 'anthropic';
    process.env.LLM_API_KEY = 'test-key';

    const classification = classifyExtractionInput('Need a modern website soon');
    let observedArgs: Parameters<StructuredCallFn>[0] | undefined;

    const mockCall: StructuredCallFn = async (args) => {
      observedArgs = args;
      return {
        items: [
          {
            id: 'llm-1',
            category: 'deliverable',
            label: 'Confirmed',
            summary: 'Website requested',
            quote: 'website',
            decisionKey: null,
          },
        ],
      };
    };

    const res = await extractWithLlm('Need a modern website soon', {
      classification,
      callModel: mockCall,
    });
    expect(res.ok).toBe(true);
    expect(observedArgs?.temperature).toBe(0);
    expect(observedArgs?.topP).toBe(1);
    expect(observedArgs?.maxOutputTokens).toBe(900);
    expect(observedArgs?.system).not.toContain('MULTI-TURN & REPLIES');
  });
});

describe('orchestrator paraphrase-repair retry & non-PII telemetry', () => {
  it('triggers one quote-repair retry on complex-adversarial inputs with >=3 downgrades and sanitizes telemetry', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const secretKey = 'gsk_secret_do_not_log';
    const rawRequest =
      '[12/14/26, 9:30 AM] Client: Build a 6-page website with Stripe checkout.\n' +
      '[12/14/26, 9:45 AM] Client: Budget is $4500 and launch by 2026-08-01.\n' +
      '```ts\nconst fake = "$99999";\n```';

    const seenCalls: Array<ExtractOptions | undefined> = [];
    const mockExtractor = vi.fn(async (_text: string, options?: ExtractOptions) => {
      seenCalls.push(options);
      if (seenCalls.length === 1) {
        // Attempt 1 emits 3 paraphrased quotes that fail verifyQuotes()
        return {
          ok: true as const,
          provider: 'openai',
          modelId: 'gpt-4o-mini',
          items: [
            {
              id: 'bad-1',
              category: 'deliverable' as const,
              label: 'Confirmed' as const,
              summary: 'Six pages site',
              quote: 'six page website please',
              decisionKey: 'scope_pages' as const,
            },
            {
              id: 'bad-2',
              category: 'constraint' as const,
              label: 'Confirmed' as const,
              summary: 'Budget is 4.5k',
              quote: 'four thousand five hundred dollars',
              decisionKey: 'budget' as const,
            },
            {
              id: 'bad-3',
              category: 'date' as const,
              label: 'Confirmed' as const,
              summary: 'August deadline',
              quote: 'first of August 2026',
              decisionKey: 'deadline' as const,
            },
          ],
        };
      }

      // Retry repairs quotes to exact verbatim substrings from rawRequest
      return {
        ok: true as const,
        provider: 'openai',
        modelId: 'gpt-4o-mini',
        items: [
          {
            id: 'good-1',
            category: 'deliverable' as const,
            label: 'Confirmed' as const,
            summary: '6-page website requested',
            quote: '6-page website',
            decisionKey: 'scope_pages' as const,
          },
          {
            id: 'good-2',
            category: 'constraint' as const,
            label: 'Confirmed' as const,
            summary: 'Budget is $4500',
            quote: 'Budget is $4500',
            decisionKey: 'budget' as const,
          },
          {
            id: 'good-3',
            category: 'date' as const,
            label: 'Confirmed' as const,
            summary: 'Launch by 2026-08-01',
            quote: 'launch by 2026-08-01',
            decisionKey: 'deadline' as const,
          },
        ],
      };
    });

    const result = await runAnalyzePipeline(rawRequest, {
      extractor: mockExtractor,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(mockExtractor).toHaveBeenCalledTimes(2);
    expect(seenCalls[0]?.classification?.complexityTier).toBe('complex-adversarial');
    expect(seenCalls[0]?.retryQuoteRepair).toBeUndefined();
    expect(seenCalls[1]?.retryQuoteRepair?.downgradedCount).toBeGreaterThanOrEqual(3);

    expect(result.response.downgradeCount).toBe(0);
    expect(result.response.classification).toEqual({
      complexityTier: 'complex-adversarial',
      domainProfile: 'ecommerce',
      preferTier: 'reasoning',
    });
    expect(result.response.clarity.confirmed).toBeGreaterThanOrEqual(3);

    const telemetryCalls = infoSpy.mock.calls.filter(
      (call) => call[0] === '[briefready] analyze_complete',
    );
    expect(telemetryCalls).toHaveLength(1);
    const payloadStr = JSON.stringify(telemetryCalls[0]?.[1] ?? {});
    expect(payloadStr).toContain('"complexityTier":"complex-adversarial"');
    expect(payloadStr).toContain('"domainProfile":"ecommerce"');
    expect(payloadStr).toContain('"preferTier":"reasoning"');
    expect(payloadStr).not.toContain('Stripe checkout');
    expect(payloadStr).not.toContain('$4500');
    expect(payloadStr).not.toContain(secretKey);
  });
});
