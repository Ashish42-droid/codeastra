import {
  BRIEF_EXPORT_FOOTER,
  TBC_TEXT,
  type AnalyzeResponse,
  type KeyDecisionId,
  type VerifiedItem,
} from '../api/brief-contract';

export type MilestoneName =
  'M1: Scope & Architecture' | 'M2: Core Build & Features' | 'M3: Content, QA & Launch';

export interface EngineeringTask {
  id: string;
  milestone: MilestoneName;
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'ready' | 'blocked';
  labels: string[];
  body: string;
  verifiedQuote: string;
  sourceProvenance?: string | undefined;
  blockedReason?: string | undefined;
}

function formatProvenance(item: VerifiedItem): string | undefined {
  const parts = [
    item.sourceName,
    item.pageOrSection,
    item.speaker
      ? item.timestamp
        ? `${item.speaker} (${item.timestamp})`
        : item.speaker
      : item.timestamp,
  ].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function resolveMilestoneForItem(item: VerifiedItem): MilestoneName {
  if (
    item.decisionKey === 'platform_tech' ||
    item.decisionKey === 'scope_pages' ||
    item.decisionKey === 'budget' ||
    item.decisionKey === 'payment_ownership' ||
    item.category === 'deliverable'
  ) {
    return 'M1: Scope & Architecture';
  }
  if (item.decisionKey === 'core_features' || item.category === 'feature') {
    return 'M2: Core Build & Features';
  }
  return 'M3: Content, QA & Launch';
}

function buildTaskTitle(item: VerifiedItem): string {
  const cleanSummary = item.summary.trim().replace(/\.+$/, '');
  if (item.decisionKey === 'platform_tech') {
    return `Configure stack & hosting: ${item.quote ?? cleanSummary}`;
  }
  if (item.decisionKey === 'scope_pages') {
    return `Implement confirmed page scope: ${item.quote ?? cleanSummary}`;
  }
  if (item.decisionKey === 'core_features' || item.category === 'feature') {
    return `Build feature: ${item.quote ?? cleanSummary}`;
  }
  if (item.decisionKey === 'definition_of_done') {
    return `Verify acceptance check: ${item.quote ?? cleanSummary}`;
  }
  if (item.decisionKey === 'content_provider') {
    return `Coordinate content handoff: ${item.quote ?? cleanSummary}`;
  }
  if (item.decisionKey === 'deadline') {
    return `Schedule launch milestone: ${item.quote ?? cleanSummary}`;
  }
  return cleanSummary.length <= 72 ? cleanSummary : `${cleanSummary.slice(0, 69)}...`;
}

const DECISION_BLOCKER_MILESTONE: Record<KeyDecisionId, MilestoneName> = {
  scope_pages: 'M1: Scope & Architecture',
  platform_tech: 'M1: Scope & Architecture',
  budget: 'M1: Scope & Architecture',
  payment_ownership: 'M1: Scope & Architecture',
  audience: 'M1: Scope & Architecture',
  core_features: 'M2: Core Build & Features',
  revision_rounds: 'M2: Core Build & Features',
  content_provider: 'M3: Content, QA & Launch',
  deadline: 'M3: Content, QA & Launch',
  definition_of_done: 'M3: Content, QA & Launch',
};

/**
 * Generates quote-grounded engineering tasks strictly from verified Confirmed findings,
 * plus explicit Blocked tasks for unconfirmed key decisions (never silently inventing work).
 */
export function buildQuoteGroundedTasks(
  analysis: Pick<AnalyzeResponse, 'items' | 'clarity'>,
): EngineeringTask[] {
  const tasks: EngineeringTask[] = [];
  const seenKeys = new Set<string>();

  const activeConfirmed = analysis.items.filter(
    (item) => item.label === 'Confirmed' && !item.supersededBy && Boolean(item.quote),
  );

  let idx = 1;
  for (const item of activeConfirmed) {
    const quote = item.quote ?? '';
    const dedupKey = `${item.decisionKey ?? item.category}:${quote.toLowerCase().trim()}`;
    if (seenKeys.has(dedupKey)) {
      continue;
    }
    seenKeys.add(dedupKey);

    const provenance = formatProvenance(item);
    const milestone = resolveMilestoneForItem(item);
    const labels = [
      'briefready',
      item.category,
      ...(item.decisionKey ? [item.decisionKey.replace(/_/g, '-')] : []),
    ];

    const bodyLines = [
      `**Summary:** ${item.summary}`,
      `**Verified Client Quote:** "${quote}"`,
      ...(provenance ? [`**Source Provenance:** ${provenance}`] : []),
      '',
      `_Grounding rule: ${BRIEF_EXPORT_FOOTER}_`,
    ];

    tasks.push({
      id: `task-${idx++}`,
      milestone,
      title: buildTaskTitle(item),
      priority:
        item.decisionKey === 'scope_pages' ||
        item.decisionKey === 'core_features' ||
        item.decisionKey === 'deadline' ||
        item.decisionKey === 'definition_of_done'
          ? 'High'
          : 'Medium',
      status: 'ready',
      labels,
      body: bodyLines.join('\n'),
      verifiedQuote: quote,
      ...(provenance ? { sourceProvenance: provenance } : {}),
    });
  }

  for (const decision of analysis.clarity.decisions) {
    if (decision.status === 'confirmed') {
      continue;
    }
    const milestone = DECISION_BLOCKER_MILESTONE[decision.key];
    const blockedReason = `Blocked: ${TBC_TEXT} (${decision.label} is currently ${decision.status})`;
    tasks.push({
      id: `task-blocked-${decision.key}`,
      milestone,
      title: `[Blocked] Confirm ${decision.label}`,
      priority: 'High',
      status: 'blocked',
      labels: ['briefready', 'blocked', 'needs-client-input'],
      body: [
        `**Status:** ${blockedReason}`,
        `**Detail:** ${decision.summary}`,
        '',
        `_Do not start implementation until client confirms this decision._`,
      ].join('\n'),
      verifiedQuote: `Blocked: ${TBC_TEXT}`,
      blockedReason,
    });
  }

  return tasks;
}

export function formatMilestonesAsGitHubMarkdown(
  title: string,
  tasks: readonly EngineeringTask[],
  outOfScope: readonly string[] = [],
): string {
  const milestones: MilestoneName[] = [
    'M1: Scope & Architecture',
    'M2: Core Build & Features',
    'M3: Content, QA & Launch',
  ];

  const lines: string[] = [
    `# Engineering Milestones: ${title.trim() || 'Draft Project Brief'}`,
    '',
    `Every ready task below cites a verbatim client quote. Unresolved dependencies remain explicitly marked \`Blocked: ${TBC_TEXT}\`.`,
  ];

  for (const m of milestones) {
    const group = tasks.filter((t) => t.milestone === m);
    if (group.length === 0) {
      continue;
    }
    lines.push('', `## ${m}`);
    for (const task of group) {
      const tag = task.status === 'blocked' ? 'BLOCKED' : task.priority;
      const prov = task.sourceProvenance ? ` (${task.sourceProvenance})` : '';
      lines.push(`- [ ] **[${tag}] ${task.title}** — Cites: \`"${task.verifiedQuote}"\`${prov}`);
    }
  }

  if (outOfScope.length > 0) {
    lines.push('', '## Out of Scope (Protected v1 Boundaries)');
    for (const boundary of outOfScope) {
      lines.push(`- **Excluded from v1:** ${boundary}`);
    }
  }

  lines.push('', '---', BRIEF_EXPORT_FOOTER);
  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  const clean = value.replace(/\r\n?/g, '\n');
  if (/[",\n]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export function formatMilestonesAsCsv(tasks: readonly EngineeringTask[]): string {
  const header = 'Title,Milestone,Priority,Labels,Body,Verified_Quote';
  const rows = tasks.map((task) =>
    [
      task.title,
      task.milestone,
      task.status === 'blocked' ? 'Blocked' : task.priority,
      task.labels.join('; '),
      task.body,
      task.verifiedQuote,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return [header, ...rows].join('\n');
}

const GITHUB_REPO_SLUG_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function isValidGitHubRepoSlug(slug: string): boolean {
  return GITHUB_REPO_SLUG_RE.test(slug.trim());
}

export function buildGitHubPrefilledIssueUrl(
  repoSlug: string,
  task: EngineeringTask,
): string | null {
  const trimmed = repoSlug.trim();
  if (!isValidGitHubRepoSlug(trimmed)) {
    return null;
  }
  const params = new URLSearchParams({
    title: task.title,
    body: task.body,
    labels: task.labels.join(','),
  });
  return `https://github.com/${trimmed}/issues/new?${params.toString()}`;
}

export function formatMilestonesAsGitHubApiJson(
  title: string,
  tasks: readonly EngineeringTask[],
  outOfScope: readonly string[] = [],
): string {
  const payload = {
    briefTitle: title.trim() || 'Draft Project Brief',
    generatedFromConfirmedOnly: true,
    outOfScope: [...outOfScope],
    footerNote: BRIEF_EXPORT_FOOTER,
    issues: tasks.map((task) => ({
      title: task.title,
      body: task.body,
      labels: task.labels,
      milestone: task.milestone,
      priority: task.priority,
      status: task.status,
      verifiedQuote: task.verifiedQuote,
      ...(task.sourceProvenance ? { sourceProvenance: task.sourceProvenance } : {}),
    })),
  };
  return JSON.stringify(payload, null, 2);
}
