'use client';

import * as React from 'react';
import { Badge } from '@fruit-labs/design';
import { CommentSeverity, CommentStatus, ReviewStatus } from '@/types';

const REVIEW_STATUS_CONFIG: Record<
  ReviewStatus,
  { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }
> = {
  not_reviewed: { label: 'Not reviewed', tone: 'neutral' },
  queued: { label: 'Queued', tone: 'accent' },
  in_progress: { label: 'Reviewing', tone: 'accent' },
  pending_approval: { label: 'Pending approval', tone: 'warning' },
  posted: { label: 'Posted', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const cfg = REVIEW_STATUS_CONFIG[status];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
}

const SEVERITY_CONFIG: Record<
  CommentSeverity,
  { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }
> = {
  bug: { label: 'Bug', tone: 'danger' },
  security: { label: 'Security', tone: 'danger' },
  performance: { label: 'Performance', tone: 'warning' },
  style: { label: 'Style', tone: 'accent' },
};

export function SeverityBadge({ severity }: { severity: CommentSeverity }) {
  const cfg = SEVERITY_CONFIG[severity];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

const COMMENT_STATUS_CONFIG: Record<
  CommentStatus,
  { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }
> = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  edited: { label: 'Edited', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'neutral' },
  posted: { label: 'Posted', tone: 'accent' },
};

export function CommentStatusBadge({ status }: { status: CommentStatus }) {
  const cfg = COMMENT_STATUS_CONFIG[status];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
}
