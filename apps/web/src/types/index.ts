export type ReviewStatus =
  | 'not_reviewed'
  | 'queued'
  | 'in_progress'
  | 'pending_approval'
  | 'posted'
  | 'failed';

export type CommentSeverity = 'bug' | 'security' | 'performance' | 'style';

export type CommentStatus = 'pending' | 'approved' | 'edited' | 'rejected' | 'posted';

export type ReviewStrictness = 'relaxed' | 'balanced' | 'strict';

export interface User {
  id: string;
  githubId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  email: string;
}

export interface Repository {
  id: string;
  githubRepoId: number;
  owner: string;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  language: string;
  description: string;
  connected: boolean;
  connectedAt?: string;
  openPrCount: number;
}

export interface PullRequest {
  id: string;
  repositoryId: string;
  number: number;
  title: string;
  authorUsername: string;
  state: 'open' | 'closed' | 'merged';
  headBranch: string;
  baseBranch: string;
  headSha: string;
  htmlUrl: string;
  reviewStatus: ReviewStatus;
  commentCount: number;
  additions: number;
  deletions: number;
  updatedAt: string;
}

export interface DiffFile {
  filename: string;
  status: 'added' | 'modified' | 'removed';
  additions: number;
  deletions: number;
  lines: string[];
}

export interface ReviewComment {
  id: string;
  reviewId: string;
  file: string;
  line: number;
  side: 'RIGHT' | 'LEFT';
  severity: CommentSeverity;
  comment: string;
  suggestedFix?: string;
  status: CommentStatus;
  editedComment?: string;
}

export interface PullRequestDetail extends PullRequest {
  repositoryFullName: string;
  latestReviewId?: string;
  files: DiffFile[];
  comments: ReviewComment[];
  modelUsed?: string;
  reviewDurationMs?: number;
}

export interface DashboardStats {
  totalPrsReviewed: number;
  prsReviewedDelta: string;
  pendingApprovalCount: number;
  averageReviewTimeSec: number;
  averageReviewTimeDelta: string;
  approvalRatePct: number;
  issuesBySeverity: Array<{
    severity: CommentSeverity;
    label: string;
    count: number;
  }>;
  weeklyActivity: {
    labels: string[];
    bugs: number[];
    security: number[];
    performance: number[];
    style: number[];
  };
  recentReviews: Array<{
    id: string;
    repoId: string;
    repoName: string;
    prNumber: number;
    prTitle: string;
    status: ReviewStatus;
    issuesFound: number;
    durationSec: number;
    reviewedAt: string;
  }>;
}

export interface UserSettings {
  model: string;
  strictness: ReviewStrictness;
  ignoredPatterns: string[];
  autoQueueOnOpen: boolean;
  autoApproveAndPost: boolean;
}
