import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DELETE_CLARIFY,
  GET_CLARIFY,
  POST_CREATE_CLARIFY,
  POST_SUBMIT_CLARIFY,
} from '@/backend/api/clarify';
import { POST_FEEDBACK, resetFeedbackRingBuffer } from '@/backend/api/feedback';
import {
  computeScopeReceiptHash,
  computeScopeReceiptHashSync,
  createEditableBriefState,
} from '@/frontend/lib/export/brief-export';
import { resetInMemoryClarifyStore } from '@/backend/clarify/store';
import {
  KEY_DECISION_LABELS,
  KEY_DECISION_OPTION_CHARTS,
  runDeterministicPipeline,
  VAGUE_STYLE_OPTION_CHART,
} from '@/backend/pipeline';
import { ClarifySessionPublicSchema, type KeyDecisionId } from '@/backend/schemas/brief';
import { resetInMemoryRateLimit } from '@/backend/rate-limit';
import { createBackendServer } from '@/backend/server';
import {
  buildGitHubPrefilledIssueUrl,
  buildQuoteGroundedTasks,
  formatMilestonesAsCsv,
  formatMilestonesAsGitHubApiJson,
  formatMilestonesAsGitHubMarkdown,
} from '@/frontend/lib/export/milestone-export';

describe('Phase 3: Option Charts, Clarification Portal & Quote-Grounded Milestone Export', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetInMemoryRateLimit();
    resetInMemoryClarifyStore();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.CLARIFY_TTL_SECONDS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('provides unambiguous Option Charts for all 10 KeyDecisionId slots that verify as Confirmed', () => {
    const keys = Object.keys(KEY_DECISION_LABELS) as KeyDecisionId[];
    expect(keys).toHaveLength(10);

    for (const key of keys) {
      const chart = KEY_DECISION_OPTION_CHARTS[key];
      expect(chart).toBeDefined();
      expect(chart.presets.length).toBeGreaterThanOrEqual(5);

      for (const preset of chart.presets) {
        const combined = `[Original Request]\nBuild a website.\n\n[Client Clarification]\n- ${KEY_DECISION_LABELS[key]}: ${preset.templateText}`;
        const run = runDeterministicPipeline(combined);
        expect(run.ok).toBe(true);
        if (!run.ok) {
          continue;
        }
        const status = run.response.clarity.decisions.find((d) => d.key === key)?.status;
        expect(
          status,
          `Preset "${preset.id}" (${preset.templateText}) for ${key} should verify as confirmed`,
        ).toBe('confirmed');
      }
    }

    expect(VAGUE_STYLE_OPTION_CHART.presets.length).toBeGreaterThanOrEqual(5);
    for (const stylePreset of VAGUE_STYLE_OPTION_CHART.presets) {
      const styleCombined = `[Original Request]\nBuild a modern website.\n\n[Client Clarification]\n- Clarification: ${stylePreset.templateText}`;
      const styleRun = runDeterministicPipeline(styleCombined);
      expect(styleRun.ok).toBe(true);
      if (styleRun.ok) {
        expect(
          styleRun.response.items.some(
            (i) => i.label === 'Confirmed' && i.quote === stylePreset.templateText,
          ),
          `Style preset "${stylePreset.id}" should verify verbatim as Confirmed`,
        ).toBe(true);
      }
    }
  });

  it('handles full clarify session lifecycle: create (7d TTL), fetch, multi-round submit with live clarity jump, sign-off, and revoke -> 404', async () => {
    const baseRun = runDeterministicPipeline('Build a modern website quickly');
    expect(baseRun.ok).toBe(true);
    if (!baseRun.ok) {
      return;
    }

    process.env.CLARIFY_TTL_SECONDS = '3600';
    const createReq = new Request('http://localhost/api/clarify', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.10' },
      body: JSON.stringify({
        originalText: 'Build a modern website quickly',
        briefTitle: baseRun.response.brief.title,
        confirmedContext: baseRun.response.brief.fields,
        openQuestions: baseRun.response.questions,
        clarity: baseRun.response.clarity,
        latestAnalysis: baseRun.response,
        rulesOnly: true,
      }),
    });

    const createRes = await POST_CREATE_CLARIFY(createReq);
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(ClarifySessionPublicSchema.safeParse(created).success).toBe(true);
    expect(created.ttlSeconds).toBe(3600);
    expect(created.version).toBe(1);
    expect(created.openQuestions[0]?.optionChart).toBeDefined();

    const token = created.token as string;
    const getRes = await GET_CLARIFY(token);
    expect(getRes.status).toBe(200);

    // Round 1 submit via Option Chart presets
    const submit1Req = new Request(`http://localhost/api/clarify/${token}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.11' },
      body: JSON.stringify({
        clientName: 'Priya Sharma',
        answers: [
          {
            questionId: 'q-1',
            label: KEY_DECISION_LABELS.scope_pages,
            question: 'How many pages?',
            answer: KEY_DECISION_OPTION_CHARTS.scope_pages.presets[1]!.templateText,
          },
          {
            questionId: 'q-2',
            label: KEY_DECISION_LABELS.deadline,
            question: 'Target date?',
            answer: 'Target launch date is 2026-09-15',
          },
        ],
        signOff: false,
      }),
    });

    const submit1Res = await POST_SUBMIT_CLARIFY(token, submit1Req);
    expect(submit1Res.status).toBe(200);
    const afterRound1 = await submit1Res.json();
    expect(afterRound1.version).toBe(2);
    expect(afterRound1.clarity.confirmed).toBe(2);
    expect(afterRound1.revisionDiff).toMatchObject({
      fromVersion: 1,
      toVersion: 2,
      previousConfirmed: 0,
      nextConfirmed: 2,
      clarityDelta: 2,
    });
    expect(afterRound1.analyzedText).toContain('[Client Clarification]');
    expect(afterRound1.analyzedText).toContain('[Original Request]');

    // Round 2 multi-round update + Sign-Off
    const submit2Req = new Request(`http://localhost/api/clarify/${token}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.11' },
      body: JSON.stringify({
        clientName: 'Priya Sharma',
        answers: [
          {
            questionId: 'q-3',
            label: KEY_DECISION_LABELS.budget,
            question: 'Budget?',
            answer: KEY_DECISION_OPTION_CHARTS.budget.presets[1]!.templateText,
          },
        ],
        signOff: true,
        signOffNote: 'Approved for sprint 1',
      }),
    });

    const submit2Res = await POST_SUBMIT_CLARIFY(token, submit2Req);
    expect(submit2Res.status).toBe(200);
    const afterRound2 = await submit2Res.json();
    expect(afterRound2.version).toBe(3);
    expect(afterRound2.clarity.confirmed).toBe(3);
    expect(afterRound2.signOff).toMatchObject({
      signedBy: 'Priya Sharma',
      note: 'Approved for sprint 1',
    });

    // Revoke link immediately -> subsequent GET/POST return 404
    const delRes = await DELETE_CLARIFY(token);
    expect(delRes.status).toBe(200);
    expect((await GET_CLARIFY(token)).status).toBe(404);
    expect((await POST_SUBMIT_CLARIFY(token, submit2Req)).status).toBe(404);
  });

  it('serves /api/clarify endpoints over standalone HTTP server with DELETE CORS support', async () => {
    process.env.FRONTEND_URL = 'https://*.vercel.app';
    const server = createBackendServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') {
        throw new Error('Expected ephemeral TCP port');
      }
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const preflight = await fetch(`${baseUrl}/api/clarify/abc`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://briefready.vercel.app' },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('access-control-allow-methods')).toContain('DELETE');

      const baseRun = runDeterministicPipeline('Build a 5 pages website');
      expect(baseRun.ok).toBe(true);
      if (!baseRun.ok) {
        return;
      }

      const createRes = await fetch(`${baseUrl}/api/clarify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://briefready.vercel.app' },
        body: JSON.stringify({
          originalText: 'Build a 5 pages website',
          briefTitle: baseRun.response.brief.title,
          confirmedContext: baseRun.response.brief.fields,
          openQuestions: baseRun.response.questions,
          clarity: baseRun.response.clarity,
          rulesOnly: true,
        }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as { token: string };

      const delRes = await fetch(`${baseUrl}/api/clarify/${created.token}`, {
        method: 'DELETE',
        headers: { Origin: 'https://briefready.vercel.app' },
      });
      expect(delRes.status).toBe(200);

      const goneRes = await fetch(`${baseUrl}/api/clarify/${created.token}`);
      expect(goneRes.status).toBe(404);
    } finally {
      delete process.env.FRONTEND_URL;
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('builds quote-grounded engineering milestones in Markdown, CSV, pre-filled GitHub URL, and API JSON formats', () => {
    const run = runDeterministicPipeline(
      'Alice (2026-06-01 09:00): Build a 5 pages Next.js website on Vercel.\nBob (2026-06-01 09:15): Budget is $3500.',
    );
    expect(run.ok).toBe(true);
    if (!run.ok) {
      return;
    }

    const tasks = buildQuoteGroundedTasks(run.response);
    const readyTasks = tasks.filter((t) => t.status === 'ready');
    const blockedTasks = tasks.filter((t) => t.status === 'blocked');

    expect(readyTasks.length).toBeGreaterThanOrEqual(3);
    expect(blockedTasks.length).toBeGreaterThan(0);

    for (const task of readyTasks) {
      expect(task.verifiedQuote).toBeTruthy();
      expect(task.verifiedQuote).not.toContain('To be confirmed');
      expect(task.sourceProvenance).toBeTruthy();
    }
    expect(readyTasks.some((t) => t.sourceProvenance?.includes('Alice'))).toBe(true);
    expect(readyTasks.some((t) => t.sourceProvenance?.includes('Bob'))).toBe(true);

    const md = formatMilestonesAsGitHubMarkdown('Client Site', tasks);
    expect(md).toContain('## 1. Setup & Architecture');
    expect(md).toContain('[Blocked: To be confirmed]');
    expect(md).toContain('5 pages');

    const csv = formatMilestonesAsCsv(tasks);
    expect(csv.split('\n')[0]).toBe('Title,Milestone,Priority,Labels,Body,Verified_Quote');
    expect(csv).toContain('$3500');

    const validUrl = buildGitHubPrefilledIssueUrl('Ashish42-droid/codeastra', readyTasks[0]!);
    expect(validUrl).toContain('https://github.com/Ashish42-droid/codeastra/issues/new?');
    expect(buildGitHubPrefilledIssueUrl('invalid slug', readyTasks[0]!)).toBeNull();

    const apiJson = JSON.parse(formatMilestonesAsGitHubApiJson('Client Site', tasks)) as {
      generatedFromConfirmedOnly: boolean;
      issues: Array<{ verifiedQuote: string }>;
    };
    expect(apiJson.generatedFromConfirmedOnly).toBe(true);
    expect(apiJson.issues.length).toBe(tasks.length);
  });

  it('handles 24,000-char multi-doc clarification snapshots within MAX_CLARIFY_BODY_BYTES', async () => {
    const padding = 'Deliver 5 pages with Next.js on Vercel for $3500 fixed budget. '.repeat(350);
    const bigText = `${padding}`.slice(0, 23_800);
    const chunks = Array.from({ length: 12 }, (_, idx) => {
      const start = idx * 1900;
      const chunkText = bigText.slice(start, start + 1900);
      return {
        id: `chunk-doc-${idx + 1}`,
        sourceType: 'pdf' as const,
        sourceName: `spec-${idx + 1}.pdf`,
        pageOrSection: `Page ${idx + 1}`,
        order: idx + 1,
        text: chunkText,
      };
    });

    const analyzed = runDeterministicPipeline(bigText, chunks);
    expect(analyzed.ok).toBe(true);
    if (!analyzed.ok) {
      return;
    }

    const createReq = new Request('http://localhost/api/clarify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalText: bigText,
        chunks,
        briefTitle: analyzed.response.brief.title,
        confirmedContext: analyzed.response.brief.fields,
        openQuestions: analyzed.response.questions,
        clarity: analyzed.response.clarity,
        latestAnalysis: analyzed.response,
        rulesOnly: true,
      }),
    });

    const createRes = await POST_CREATE_CLARIFY(createReq);
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { token: string; sharePath: string };

    const getRes = await GET_CLARIFY(created.token);
    expect(getRes.status).toBe(200);

    const submitReq = new Request(`http://localhost/api/clarify/${created.token}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Dana Park',
        signOff: true,
        answers: [
          {
            questionId: 'q-rev',
            label: 'Revision Rounds',
            question: 'How many revision rounds are included?',
            answer: '2 revision rounds included',
          },
        ],
      }),
    });
    const submitRes = await POST_SUBMIT_CLARIFY(created.token, submitReq);
    expect(submitRes.status).toBe(200);
    const updated = ClarifySessionPublicSchema.parse(await submitRes.json());
    expect(updated.signOff?.signedBy).toBe('Dana Park');
  });

  it('persists and merges protected outOfScope boundaries across POST /api/clarify, GET, and submit', async () => {
    const baseRun = runDeterministicPipeline(
      'Build a 5 page website for $3500. No mobile app in v1.',
    );
    expect(baseRun.ok).toBe(true);
    if (!baseRun.ok) {
      return;
    }

    const createReq = new Request('http://localhost/api/clarify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalText: 'Build a 5 page website for $3500. No mobile app in v1.',
        briefTitle: baseRun.response.brief.title,
        confirmedContext: baseRun.response.brief.fields,
        outOfScope: ['No mobile app in v1', 'No ERP integration in v1'],
        openQuestions: baseRun.response.questions,
        clarity: baseRun.response.clarity,
        latestAnalysis: baseRun.response,
        rulesOnly: true,
      }),
    });

    const createRes = await POST_CREATE_CLARIFY(createReq);
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { token: string };

    const getRes = await GET_CLARIFY(created.token);
    expect(getRes.status).toBe(200);
    const fetched = ClarifySessionPublicSchema.parse(await getRes.json());
    expect(fetched.outOfScope).toContain('No mobile app in v1');
    expect(fetched.outOfScope).toContain('No ERP integration in v1');

    const submitReq = new Request(`http://localhost/api/clarify/${created.token}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Dana Park',
        signOff: true,
        outOfScope: ['Excluding print brochures in v1'],
        answers: [
          {
            questionId: 'q-rev',
            label: 'Revision Rounds',
            question: 'How many revision rounds are included?',
            answer: '2 revision rounds included',
          },
        ],
      }),
    });
    const submitRes = await POST_SUBMIT_CLARIFY(created.token, submitReq);
    expect(submitRes.status).toBe(200);
    const updated = ClarifySessionPublicSchema.parse(await submitRes.json());
    expect(updated.outOfScope).toContain('No mobile app in v1');
    expect(updated.outOfScope).toContain('Excluding print brochures in v1');
  });

  it('serializes concurrent clarify submissions without dropping answers or regressing version and rejects no-op duplicates', async () => {
    const baseRun = runDeterministicPipeline('Build a 5 page marketing website.');
    expect(baseRun.ok).toBe(true);
    if (!baseRun.ok) return;

    const createRes = await POST_CREATE_CLARIFY(
      new Request('http://localhost/api/clarify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalText: 'Build a 5 page marketing website.',
          briefTitle: baseRun.response.brief.title,
          confirmedContext: baseRun.response.brief.fields,
          outOfScope: ['No mobile app in v1'],
          openQuestions: baseRun.response.questions,
          clarity: baseRun.response.clarity,
          latestAnalysis: baseRun.response,
          rulesOnly: true,
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { token: string };

    const req1 = new Request(`http://localhost/api/clarify/${created.token}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Alex Kim',
        answers: [
          {
            questionId: 'q-budget',
            label: 'Budget',
            question: 'What is the budget?',
            answer: 'Budget is $4000 fixed',
          },
        ],
      }),
    });
    const req2 = new Request(`http://localhost/api/clarify/${created.token}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Alex Kim',
        signOff: true,
        answers: [
          {
            questionId: 'q-rev',
            label: 'Revision Rounds',
            question: 'How many revisions?',
            answer: '2 revision rounds included',
          },
        ],
      }),
    });

    const [res1, res2] = await Promise.all([
      POST_SUBMIT_CLARIFY(created.token, req1),
      POST_SUBMIT_CLARIFY(created.token, req2),
    ]);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const latestRes = await GET_CLARIFY(created.token);
    const latest = ClarifySessionPublicSchema.parse(await latestRes.json());
    expect(latest.version).toBe(3);
    expect(latest.submissions).toHaveLength(2);
    expect(latest.outOfScope).toContain('No mobile app in v1');
    expect(latest.signOff?.signedBy).toBe('Alex Kim');

    const dupRes = await POST_SUBMIT_CLARIFY(
      created.token,
      new Request(`http://localhost/api/clarify/${created.token}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: 'Alex Kim',
          signOff: true,
          answers: [
            {
              questionId: 'q-rev',
              label: 'Revision Rounds',
              question: 'How many revisions?',
              answer: '2 revision rounds included',
            },
          ],
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
  });

  it('orders milestone tasks in 4 engineering stages, produces canonical SHA-256 hashes, and strips CR/LF in feedback', async () => {
    const run = runDeterministicPipeline(
      'Build a 5 page website with Stripe checkout on Next.js for $4000 fixed, launch 2026-07-01.',
    );
    expect(run.ok).toBe(true);
    if (!run.ok) return;

    const tasks = buildQuoteGroundedTasks(run.response);
    const md = formatMilestonesAsGitHubMarkdown('Portal', tasks);
    const idx1 = md.indexOf('## 1. Setup & Architecture');
    const idx2 = md.indexOf('## 2. Core Features');
    const idx3 = md.indexOf('## 3. Constraints & Integrations');
    const idx4 = md.indexOf('## 4. QA & Acceptance');
    expect(idx1).toBeGreaterThan(-1);
    expect(idx2).toBeGreaterThan(idx1);
    expect(idx3).toBeGreaterThan(idx2);
    expect(idx4).toBeGreaterThan(idx3);

    const stateA = createEditableBriefState(run.response);
    stateA.outOfScope = ['No mobile app', 'No SEO copywriting'];
    const stateB = {
      ...stateA,
      sections: [...stateA.sections].reverse(),
      outOfScope: ['No SEO copywriting', 'No mobile app', 'No SEO copywriting'],
    };
    const syncA = computeScopeReceiptHashSync(stateA, null);
    const syncB = computeScopeReceiptHashSync(stateB, null);
    const asyncA = await computeScopeReceiptHash(stateA, null);
    expect(syncA.fullHash).toBe(syncB.fullHash);
    expect(asyncA.fullHash).toBe(syncA.fullHash);

    resetFeedbackRingBuffer();
    const res = await POST_FEEDBACK(
      new Request('http://localhost/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'bug',
          message: 'Test message with enough characters for validation.',
          replyEmail: 'tester@example.com',
          pageContext: 'workspace\r\nInjected-Header: evil',
        }),
      }),
    );
    expect(res.status).toBe(201);
    const payload = (await res.json()) as { mailtoUrl?: string };
    expect(payload.mailtoUrl).toBeTruthy();
    expect(decodeURIComponent(payload.mailtoUrl ?? '')).not.toContain('workspace\r\n');
  });
});
