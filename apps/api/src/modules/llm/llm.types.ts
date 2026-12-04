export type AiCommentSeverity = 'bug' | 'security' | 'performance' | 'style';
export type ReviewStrictness = 'relaxed' | 'balanced' | 'strict';

export interface LlmDiffFileInput {
  filename: string;
  status: string;
  lines: string[];
  validRightLines: number[];
}

export interface LlmReviewInput {
  prTitle: string;
  prNumber: number;
  baseBranch: string;
  headBranch: string;
  model: string;
  strictness: ReviewStrictness;
  files: LlmDiffFileInput[];
}

export interface AiReviewCommentItem {
  file: string;
  line: number;
  severity: AiCommentSeverity;
  comment: string;
  suggestedFix?: string;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmProvider {
  reviewDiff(input: LlmReviewInput): Promise<AiReviewCommentItem[]>;
}
