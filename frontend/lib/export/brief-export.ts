import { BRIEF_EXPORT_FOOTER, KEY_DECISION_LABELS, TBC_TEXT } from '../api/brief-contract';
import type {
  AnalyzeResponse,
  ClarifySignOff,
  ClaritySummary,
  ClientQuestion,
  KeyDecisionId,
  Label,
  ScopeRevisionDiff,
  VerifiedItem,
} from '../api/brief-contract';

export type BriefSectionKey =
  | 'overview'
  | 'deliverables'
  | 'features'
  | 'constraints'
  | 'timeline'
  | 'responsibilities'
  | 'technical'
  | 'audience'
  | 'acceptance';

export const DECISION_TO_BRIEF_SECTION: Record<KeyDecisionId, BriefSectionKey> = {
  scope_pages: 'deliverables',
  core_features: 'features',
  content_provider: 'responsibilities',
  deadline: 'timeline',
  definition_of_done: 'acceptance',
  budget: 'constraints',
  audience: 'audience',
  platform_tech: 'technical',
  revision_rounds: 'constraints',
  payment_ownership: 'constraints',
};

export const BRIEF_SECTION_TO_DECISION: Partial<Record<BriefSectionKey, KeyDecisionId>> = {
  deliverables: 'scope_pages',
  features: 'core_features',
  constraints: 'budget',
  timeline: 'deadline',
  responsibilities: 'content_provider',
  technical: 'platform_tech',
  audience: 'audience',
  acceptance: 'definition_of_done',
};

export interface EditableBriefSection {
  key: BriefSectionKey;
  label: string;
  value: string;
  status: 'confirmed' | 'to_be_confirmed';
  quotes: string[];
}

export interface EditableChecklistDecision {
  id: string;
  decisionKey?: KeyDecisionId;
  title: string;
  text: string;
  status: Label;
  checked: boolean;
  quote?: string;
}

export interface EditableBriefState {
  title: string;
  sections: EditableBriefSection[];
  outOfScope: string[];
  needsClarification: AnalyzeResponse['brief']['needsClarification'];
  checklist: EditableChecklistDecision[];
  questions: ClientQuestion[];
  clarity: ClaritySummary;
  footerNote: string;
}

function collectConfirmedSection(
  key: BriefSectionKey,
  label: string,
  items: readonly VerifiedItem[],
  predicate: (item: VerifiedItem) => boolean,
): EditableBriefSection {
  const matched = items.filter((item) => item.label === 'Confirmed' && predicate(item));
  if (matched.length === 0) {
    return {
      key,
      label,
      value: TBC_TEXT,
      status: 'to_be_confirmed',
      quotes: [],
    };
  }
  const uniqueSummaries = Array.from(new Set(matched.map((item) => item.summary))).join('; ');
  const uniqueQuotes = Array.from(
    new Set(
      matched
        .map((item) => item.quote)
        .filter((q): q is string => typeof q === 'string' && q.length > 0),
    ),
  );
  return {
    key,
    label,
    value: uniqueSummaries,
    status: 'confirmed',
    quotes: uniqueQuotes,
  };
}

/**
 * Builds editable 9-section Project Brief state strictly from verified Confirmed findings.
 * Never places Unclear or Missing claims as facts into any brief section.
 */
export function createEditableBriefState(
  response: Pick<AnalyzeResponse, 'brief' | 'items' | 'questions' | 'clarity' | 'outOfScope'>,
): EditableBriefState {
  const { brief, items, questions, clarity, outOfScope: responseOutOfScope } = response;

  const sections: EditableBriefSection[] = [
    collectConfirmedSection(
      'overview',
      'Project Overview',
      items,
      (item) => item.category === 'deliverable' && !item.decisionKey,
    ),
    collectConfirmedSection(
      'deliverables',
      'Deliverables',
      items,
      (item) =>
        (item.category === 'deliverable' && !item.decisionKey) ||
        item.decisionKey === 'scope_pages',
    ),
    collectConfirmedSection(
      'features',
      'Core Features',
      items,
      (item) => item.category === 'feature' || item.decisionKey === 'core_features',
    ),
    collectConfirmedSection(
      'constraints',
      'Constraints',
      items,
      (item) =>
        item.decisionKey === 'budget' ||
        item.decisionKey === 'revision_rounds' ||
        item.decisionKey === 'payment_ownership' ||
        (item.category === 'constraint' && item.decisionKey !== 'platform_tech'),
    ),
    collectConfirmedSection(
      'timeline',
      'Timeline',
      items,
      (item) => item.category === 'date' || item.decisionKey === 'deadline',
    ),
    collectConfirmedSection(
      'responsibilities',
      'Responsibilities',
      items,
      (item) => item.category === 'responsibility' || item.decisionKey === 'content_provider',
    ),
    collectConfirmedSection(
      'technical',
      'Technical Requirements',
      items,
      (item) => item.decisionKey === 'platform_tech',
    ),
    collectConfirmedSection(
      'audience',
      'Target Audience',
      items,
      (item) => item.decisionKey === 'audience',
    ),
    collectConfirmedSection(
      'acceptance',
      'Acceptance Criteria',
      items,
      (item) => item.decisionKey === 'definition_of_done',
    ),
  ];

  const checklist: EditableChecklistDecision[] = clarity.decisions.map((decision) => {
    const matchingItems = items.filter((item) => item.decisionKey === decision.key);
    const confirmedItem = matchingItems.find((i) => i.label === 'Confirmed');
    const unclearItem = matchingItems.find((i) => i.label === 'Unclear');

    const statusLabel: Label =
      decision.status === 'confirmed'
        ? 'Confirmed'
        : decision.status === 'unclear'
          ? 'Unclear'
          : 'Missing';

    const evidenceQuote = confirmedItem?.quote ?? unclearItem?.quote ?? undefined;

    return {
      id: `chk-decision-${decision.key}`,
      decisionKey: decision.key,
      title: KEY_DECISION_LABELS[decision.key],
      text: confirmedItem?.summary ?? unclearItem?.summary ?? decision.summary,
      status: statusLabel,
      checked: statusLabel === 'Confirmed',
      ...(evidenceQuote ? { quote: evidenceQuote } : {}),
    };
  });

  const outOfScope = Array.from(
    new Set([
      ...(responseOutOfScope ?? []),
      ...items
        .filter(
          (item) =>
            !item.supersededBy &&
            item.label === 'Confirmed' &&
            item.category === 'constraint' &&
            /^(?:(?:v1\s+)?scope\s+(?:exclusions|restrictions)|out\s+of\s+scope)\s+confirmed:/i.test(
              item.summary,
            ),
        )
        .flatMap((item) => (item.quote ?? '').split(/[;\n]+/))
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    ]),
  );

  return {
    title: brief.title,
    sections,
    outOfScope,
    needsClarification: brief.needsClarification.map((note) => ({ ...note })),
    checklist,
    questions: questions.map((q) => ({ ...q })),
    clarity,
    footerNote: brief.footerNote || BRIEF_EXPORT_FOOTER,
  };
}

export function buildEditedMarkdown(state: EditableBriefState): string {
  const lines: string[] = [
    `# ${state.title.trim() || 'Draft Project Brief'}`,
    '',
    `**Clarity:** ${state.clarity.label}`,
    '',
    '## Project Brief (Confirmed Facts Only)',
    ...state.sections.map((section) => {
      const citations =
        section.quotes.length > 0
          ? ` *(cites: ${section.quotes.map((q) => `"${q}"`).join(', ')})*`
          : '';
      return `- **${section.label}:** ${section.value}${citations}`;
    }),
  ];

  const outOfScopeList = state.outOfScope ?? [];
  if (outOfScopeList.length > 0) {
    lines.push('', '## Explicitly Out of Scope (Protected v1 Boundaries)');
    for (const boundary of outOfScopeList) {
      lines.push(`- ${boundary}`);
    }
  }

  if (state.needsClarification.length > 0) {
    lines.push('', '## Needs Clarification (Not Confirmed)');
    for (const note of state.needsClarification) {
      lines.push(`- "${note.quote}" - ${note.summary} (${note.why_vague})`);
    }
  }

  lines.push('', '## 10-Decision Readiness Checklist');
  for (const item of state.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`- ${box} **${item.title} [${item.status}]:** ${item.text}`);
  }

  if (state.questions.length > 0) {
    lines.push('', '## Prioritised Client Questions');
    state.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority}]** ${q.question} *(Risk: ${q.riskIfUnanswered})*`);
    });
  }

  lines.push('', '---', state.footerNote);
  return lines.join('\n');
}

export function buildEditedPlainText(state: EditableBriefState): string {
  const title = state.title.trim() || 'Draft Project Brief';
  const lines: string[] = [
    title.toUpperCase(),
    `Clarity: ${state.clarity.label}`,
    '',
    'PROJECT BRIEF (CONFIRMED FACTS ONLY)',
    ...state.sections.map((section) => `- ${section.label}: ${section.value}`),
  ];

  const outOfScopeList = state.outOfScope ?? [];
  if (outOfScopeList.length > 0) {
    lines.push('', 'EXPLICITLY OUT OF SCOPE (PROTECTED V1 BOUNDARIES)');
    for (const boundary of outOfScopeList) {
      lines.push(`- ${boundary}`);
    }
  }

  if (state.needsClarification.length > 0) {
    lines.push('', 'NEEDS CLARIFICATION');
    for (const note of state.needsClarification) {
      lines.push(`- "${note.quote}": ${note.why_vague}`);
    }
  }

  lines.push('', 'CHECKLIST');
  for (const item of state.checklist) {
    const box = item.checked ? '[x]' : '[ ]';
    lines.push(`${box} ${item.title} (${item.status}): ${item.text}`);
  }

  if (state.questions.length > 0) {
    lines.push('', 'CLIENT QUESTIONS');
    state.questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${q.priority}] ${q.question} (Risk: ${q.riskIfUnanswered})`);
    });
  }

  lines.push('', state.footerNote);
  return lines.join('\n');
}

export function formatSingleQuestionMessage(q: ClientQuestion): string {
  return `${q.question} (${q.riskIfUnanswered})`;
}

export function formatAllQuestionsMessage(questions: readonly ClientQuestion[]): string {
  if (questions.length === 0) {
    return 'No open clarification questions remain.';
  }
  const lines: string[] = [
    'Before we lock scope and timeline, could you please confirm the following details?',
    '',
  ];
  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${q.priority}] ${q.question}`);
    lines.push(`   Why this matters: ${q.riskIfUnanswered}`);
  });
  return lines.join('\n');
}

export function buildDownloadFilename(title: string, ext: 'md' | 'txt'): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'briefready-brief'}.${ext}`;
}

export interface KickoffReceiptMeta {
  clarifySignOff?: ClarifySignOff | null | undefined;
  revisionDiff?: ScopeRevisionDiff | null | undefined;
  shareToken?: string | null | undefined;
  verifiedQuotesBySection?: Partial<Record<BriefSectionKey, string[]>> | undefined;
}

export interface ScopeReceiptHashResult {
  shortHash: string;
  fullHash: string;
  canonicalPayload: string;
  algorithm: 'SHA-256';
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const withOneLen = bytes.length + 1;
  const padZeroes = (64 - ((withOneLen + 8) % 64)) % 64;
  const totalLen = withOneLen + padZeroes + 8;
  const buffer = new Uint8Array(totalLen);
  buffer.set(bytes);
  buffer[bytes.length] = 0x80;

  const view = new DataView(buffer.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const entry = (value as Record<string, unknown>)[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeValue(entry);
      }
    }
    return sorted;
  }
  return value;
}

function buildCanonicalScopeReceiptPayload(
  state: EditableBriefState,
  signOff?: ClarifySignOff | null,
  verifiedQuotesBySection?: Partial<Record<BriefSectionKey, string[]>>,
): string {
  const confirmedSections = state.sections
    .filter((s) => s.status === 'confirmed' && s.value.trim() !== TBC_TEXT)
    .map((s) => ({
      key: s.key,
      label: s.label,
      value: s.value.trim(),
      quotes: [...(verifiedQuotesBySection?.[s.key] ?? s.quotes)].map((q) => q.trim()),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));

  const canonicalObject = canonicalizeValue({
    title: state.title.trim() || 'Draft Project Brief',
    clarity: {
      confirmed: state.clarity.confirmed,
      total: state.clarity.total,
      label: state.clarity.label,
    },
    confirmedSections,
    outOfScope: Array.from(
      new Set((state.outOfScope ?? []).map((item) => item.trim()).filter(Boolean)),
    ).sort(),
    signOff: signOff
      ? {
          signedBy: signOff.signedBy.trim(),
          signedAt: signOff.signedAt.trim(),
          ...(signOff.note ? { note: signOff.note.trim() } : {}),
        }
      : null,
  });

  return JSON.stringify(canonicalObject);
}

/**
 * Synchronous deterministic SHA-256 fingerprint over the confirmed scope, exclusions, clarity, and sign-off.
 */
export function computeScopeReceiptHashSync(
  state: EditableBriefState,
  signOff?: ClarifySignOff | null,
  verifiedQuotesBySection?: Partial<Record<BriefSectionKey, string[]>>,
): ScopeReceiptHashResult {
  const canonicalPayload = buildCanonicalScopeReceiptPayload(
    state,
    signOff,
    verifiedQuotesBySection,
  );
  const fullHash = sha256HexSync(canonicalPayload);
  return {
    shortHash: fullHash.slice(0, 12),
    fullHash,
    canonicalPayload,
    algorithm: 'SHA-256',
  };
}

/**
 * Web Crypto SHA-256 fingerprint with deterministic pure-TypeScript fallback for non-browser tests.
 */
export async function computeScopeReceiptHash(
  state: EditableBriefState,
  signOff?: ClarifySignOff | null,
  verifiedQuotesBySection?: Partial<Record<BriefSectionKey, string[]>>,
): Promise<ScopeReceiptHashResult> {
  const canonicalPayload = buildCanonicalScopeReceiptPayload(
    state,
    signOff,
    verifiedQuotesBySection,
  );
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    try {
      const encoded = new TextEncoder().encode(canonicalPayload);
      const digest = await subtle.digest('SHA-256', encoded);
      const fullHash = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return {
        shortHash: fullHash.slice(0, 12),
        fullHash,
        canonicalPayload,
        algorithm: 'SHA-256',
      };
    } catch {
      // Fallback cleanly to deterministic SHA-256 implementation
    }
  }
  const fullHash = sha256HexSync(canonicalPayload);
  return {
    shortHash: fullHash.slice(0, 12),
    fullHash,
    canonicalPayload,
    algorithm: 'SHA-256',
  };
}

/**
 * Builds a concise 1-page Mutual Kickoff Scope Receipt Markdown document grounded strictly
 * in confirmed facts, exact client quotes, explicit v1 exclusions, revision diff, sign-off,
 * and its SHA-256 integrity fingerprint.
 */
export function buildKickoffReceiptMarkdown(
  state: EditableBriefState,
  receiptMeta: KickoffReceiptMeta = {},
  hashOverride?: ScopeReceiptHashResult,
): string {
  const hashResult =
    hashOverride ??
    computeScopeReceiptHashSync(
      state,
      receiptMeta.clarifySignOff,
      receiptMeta.verifiedQuotesBySection,
    );
  const title = state.title.trim() || 'Draft Project Brief';
  const confirmedSections = state.sections.filter(
    (section) => section.status === 'confirmed' && section.value.trim() !== TBC_TEXT,
  );
  const openCount = state.sections.length - confirmedSections.length;

  const lines: string[] = [
    `# Kickoff Scope Receipt — ${title}`,
    '',
    `- **Clarity Score:** ${state.clarity.confirmed}/${state.clarity.total} (${state.clarity.label})`,
    `- **Scope Integrity Fingerprint (SHA-256):** \`${hashResult.shortHash}\` (\`${hashResult.fullHash}\`)`,
  ];

  if (receiptMeta.shareToken) {
    lines.push(`- **Clarification Portal Ref:** \`/c/${receiptMeta.shareToken}\``);
  }

  lines.push('', '## 1. Confirmed Scope & Verbatim Client Quotes');
  if (confirmedSections.length === 0) {
    lines.push(
      `- *No confirmed deliverables locked yet (${openCount} brief sections still To be confirmed).*`,
    );
  } else {
    for (const section of confirmedSections) {
      const quotes = receiptMeta.verifiedQuotesBySection?.[section.key] ?? section.quotes;
      const quoteText =
        quotes.length > 0 ? ` — *Verified quotes: ${quotes.map((q) => `"${q}"`).join(', ')}*` : '';
      lines.push(`- **${section.label}:** ${section.value}${quoteText}`);
    }
    if (openCount > 0) {
      lines.push(
        `- *Unresolved sections kept To be confirmed: ${openCount} (not assumed into kickoff scope).*`,
      );
    }
  }

  lines.push('', '## 2. Explicitly Out of Scope (Protected v1 Boundaries)');
  const exclusions = state.outOfScope ?? [];
  if (exclusions.length === 0) {
    lines.push('- *No explicit v1 exclusions locked yet.*');
  } else {
    for (const entry of exclusions) {
      lines.push(`- ${entry}`);
    }
  }

  if (receiptMeta.revisionDiff) {
    const diff = receiptMeta.revisionDiff;
    const sign = diff.clarityDelta >= 0 ? `+${diff.clarityDelta}` : `${diff.clarityDelta}`;
    lines.push(
      '',
      `## 3. Revision Diff (v${diff.fromVersion} → v${diff.toVersion})`,
      `- **Clarity Transition:** ${diff.previousConfirmed}/10 → ${diff.nextConfirmed}/10 (${sign}) · Resolved open questions: ${diff.resolvedQuestions}`,
    );
    for (const transition of diff.transitions.slice(0, 6)) {
      lines.push(
        `  - **${transition.label}:** \`${transition.fromStatus}\` → \`${transition.toStatus}\` (${transition.reason})`,
      );
    }
    for (const note of diff.contradictionNotes) {
      lines.push(`  - Notice: ${note}`);
    }
  }

  lines.push('', '## Client Sign-Off Receipt');
  if (receiptMeta.clarifySignOff) {
    lines.push(
      `- **Status:** Confirmed & Signed Off`,
      `- **Signed by:** ${receiptMeta.clarifySignOff.signedBy}`,
      `- **Timestamp:** ${receiptMeta.clarifySignOff.signedAt}`,
    );
    if (receiptMeta.clarifySignOff.note) {
      lines.push(`- **Client Note:** ${receiptMeta.clarifySignOff.note}`);
    }
  } else {
    lines.push('- **Status:** Pending Client Sign-Off');
  }

  lines.push('', '---', state.footerNote);
  return lines.join('\n');
}
