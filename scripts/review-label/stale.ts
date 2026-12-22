export const READY_LABEL = 'Ready for Human Review';

const DECISION_LABEL = 'needs:maintainer-decision';
const COMPLIANCE_LABEL = 'needs:compliance';
const TEAM_LABEL = 'e2e team';
const RISK_LOW_LABEL = 'risk:low';
const RISK_MEDIUM_LABEL = 'risk:medium';
const RISK_HIGH_LABEL = 'risk:high';
const PUBLIC_API_LABEL = 'public-api';
const BOT_APPROVED_LABEL = 'e2e bot approved';

const NO_HUMAN_REVIEW_REASON = 'no human review needed (same-repo `e2e team`, `risk:low`, `e2e bot approved`, no `public-api`, targeting `main`)';

const FAILED_CHECK_CONCLUSIONS = new Set(['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE', 'ACTION_REQUIRED']);
const FAILED_STATUS_STATES = new Set(['FAILURE', 'ERROR']);

export interface HeadRun {
  readonly workflow: string;
  readonly id: number;
  readonly status: string;
  readonly conclusion: string | null;
}

export interface HeadStatus {
  readonly name: string;
  readonly state: string;
}

export interface LabeledPullRequest {
  number: number;
  mergeable: string;
  isDraft: boolean;
  isCrossRepository: boolean;
  baseRefName: string;
  labels: string[];
  verdicts: { state: string; author: string | null }[];
  failedChecks?: readonly string[];
}

export function failingHeadChecks(runs: readonly HeadRun[], statuses: readonly HeadStatus[] = []): string[] {
  const latestByWorkflow = new Map<string, HeadRun>();
  for (const run of runs) {
    const prev = latestByWorkflow.get(run.workflow);
    if (prev === undefined || run.id > prev.id) latestByWorkflow.set(run.workflow, run);
  }
  const failed: string[] = [];
  for (const [workflow, run] of latestByWorkflow) {
    if (run.status === 'COMPLETED' && run.conclusion !== null && FAILED_CHECK_CONCLUSIONS.has(run.conclusion)) {
      failed.push(workflow);
    }
  }
  for (const status of statuses) {
    if (FAILED_STATUS_STATES.has(status.state)) failed.push(status.name);
  }
  return failed.toSorted();
}

export function noHumanReviewNeeded(pr: Pick<LabeledPullRequest, 'isCrossRepository' | 'baseRefName' | 'labels'>): boolean {
  return (
    !pr.isCrossRepository &&
    pr.baseRefName === 'main' &&
    pr.labels.includes(TEAM_LABEL) &&
    pr.labels.includes(RISK_LOW_LABEL) &&
    pr.labels.includes(BOT_APPROVED_LABEL) &&
    !pr.labels.includes(RISK_MEDIUM_LABEL) &&
    !pr.labels.includes(RISK_HIGH_LABEL) &&
    !pr.labels.includes(PUBLIC_API_LABEL)
  );
}

export function staleReasons(pr: LabeledPullRequest): string[] {
  const reasons: string[] = [];
  if (pr.mergeable === 'CONFLICTING') reasons.push('merge conflict');
  if (pr.isDraft) reasons.push('draft');
  if (pr.labels.includes(COMPLIANCE_LABEL)) reasons.push(`the \`${COMPLIANCE_LABEL}\` label is still on`);
  if (pr.labels.includes(DECISION_LABEL)) reasons.push(`a maintainer has not decided on this PR yet (\`${DECISION_LABEL}\`); nothing to fix, a maintainer removes the label`);
  const requesters = pr.verdicts.filter(({ state }) => state === 'CHANGES_REQUESTED').map(({ author }) => author ?? 'ghost');
  if (requesters.length > 0) reasons.push(`changes requested by ${requesters.join(', ')}`);
  if (pr.failedChecks !== undefined && pr.failedChecks.length > 0) {
    reasons.push(`failing CI: ${pr.failedChecks.slice(0, 5).join(', ')}`);
  }
  return reasons;
}

export function sweepReasons(pr: LabeledPullRequest): string[] {
  const reasons = staleReasons(pr);
  if (noHumanReviewNeeded(pr)) reasons.push(NO_HUMAN_REVIEW_REASON);
  return reasons;
}
