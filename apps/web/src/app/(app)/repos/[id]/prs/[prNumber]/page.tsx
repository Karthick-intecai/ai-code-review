'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Badge,
  Breadcrumbs,
  Button,
  Callout,
  Card,
  CodeBlock,
  ConfirmDialog,
  DiffView,
  EmptyState,
  Heading,
  SegmentedControl,
  Skeleton,
  Spinner,
  Stack,
  Text,
  Textarea,
  toast,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import {
  CommentStatusBadge,
  ReviewStatusBadge,
  SeverityBadge,
} from '@/components/StatusBadges';
import { CommentSeverity, PullRequestDetail, ReviewComment } from '@/types';

interface EnqueueReviewResponse {
  reviewId: string;
  jobId: string;
  status: 'queued';
}

interface ReviewStatusResponse {
  reviewId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  errorMessage?: string;
  durationMs?: number;
  commentCount?: number;
}

interface PostReviewResponse {
  reviewId: string;
  postedCount: number;
  githubReviewId: number;
  githubReviewUrl: string;
}

export default function PullRequestReviewPage() {
  const params = useParams<{ id: string; prNumber: string }>();
  const router = useRouter();
  const repoId = params.id;
  const prNumber = Number(params.prNumber);

  const [detail, setDetail] = React.useState<PullRequestDetail | null>(null);
  const [comments, setComments] = React.useState<ReviewComment[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reviewing, setReviewing] = React.useState(false);
  const [posting, setPosting] = React.useState(false);
  const [jobState, setJobState] = React.useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = React.useState<string>('all');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftText, setDraftText] = React.useState('');
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const loadDetail = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PullRequestDetail>(
        `/repositories/${repoId}/pull-requests/${prNumber}`,
      );
      setDetail(data);
      setComments(data.comments ?? []);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 401) {
        router.push('/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load pull request');
    } finally {
      setLoading(false);
    }
  }, [repoId, prNumber, router]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleRunAiReview = async () => {
    setReviewing(true);
    setJobState('queued');
    try {
      const res = await apiFetch<EnqueueReviewResponse>(
        `/repositories/${repoId}/pull-requests/${prNumber}/reviews`,
        { method: 'POST' },
      );

      toast({
        title: 'AI review queued',
        description: 'Grok is analyzing the pull request diff.',
      });

      const poll = async () => {
        try {
          const statusRes = await apiFetch<ReviewStatusResponse>(
            `/reviews/${res.reviewId}/status`,
          );
          setJobState(statusRes.status);

          if (statusRes.status === 'completed') {
            setReviewing(false);
            setJobState(null);
            toast({
              title: 'AI review completed',
              description: `${statusRes.commentCount ?? 0} comment(s) generated.`,
            });
            await loadDetail();
            return;
          }

          if (statusRes.status === 'failed') {
            setReviewing(false);
            setJobState(null);
            toast({
              title: 'AI review failed',
              description: statusRes.errorMessage ?? 'Please try again.',
            });
            return;
          }

          setTimeout(() => void poll(), 2000);
        } catch {
          setReviewing(false);
          setJobState(null);
        }
      };

      setTimeout(() => void poll(), 1500);
    } catch (err) {
      setReviewing(false);
      setJobState(null);
      toast({
        title: 'Failed to queue review',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  if (loading) {
    return (
      <Stack gap={4}>
        <Skeleton height={24} width="40%" />
        <Skeleton height={44} width="80%" />
        <Skeleton height={260} />
      </Stack>
    );
  }

  if (error || !detail) {
    return (
      <EmptyState
        icon="warning"
        title="Could not load pull request"
        description={error ?? 'Pull request not found.'}
        action={
          <Button onClick={() => router.push(`/repos/${repoId}/prs`)}>
            Back to pull requests
          </Button>
        }
      />
    );
  }

  const activeReviewId = detail.latestReviewId ?? comments[0]?.reviewId;

  const approvedCount = comments.filter(
    (c) => c.status === 'approved' || c.status === 'edited',
  ).length;

  const visibleComments = comments.filter((c) =>
    severityFilter === 'all' ? true : c.severity === (severityFilter as CommentSeverity),
  );

  const updateCommentStatus = async (
    commentId: string,
    status: 'approved' | 'rejected',
  ) => {
    if (!activeReviewId) return;
    try {
      const updated = await apiFetch<ReviewComment>(
        `/reviews/${activeReviewId}/comments/${commentId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
    } catch (err) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Could not update comment.',
      });
    }
  };

  const startEdit = (comment: ReviewComment) => {
    setEditingId(comment.id);
    setDraftText(comment.editedComment ?? comment.comment);
  };

  const saveEdit = async (commentId: string) => {
    const trimmed = draftText.trim();
    if (!trimmed || !activeReviewId) return;
    try {
      const updated = await apiFetch<ReviewComment>(
        `/reviews/${activeReviewId}/comments/${commentId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'edited', editedComment: trimmed }),
        },
      );
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      setEditingId(null);
      toast({ title: 'Comment updated & approved' });
    } catch (err) {
      toast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Could not save comment edit.',
      });
    }
  };

  const handlePostApproved = async () => {
    if (!activeReviewId) return;
    setPosting(true);
    try {
      const result = await apiFetch<PostReviewResponse>(
        `/reviews/${activeReviewId}/post`,
        { method: 'POST' },
      );
      setConfirmOpen(false);
      toast({
        title: 'Review posted to GitHub',
        description: `${result.postedCount} approved comment(s) published on PR #${prNumber}.`,
      });
      await loadDetail();
    } catch (err) {
      toast({
        title: 'Failed to post review',
        description: err instanceof Error ? err.message : 'Could not post comments to GitHub.',
      });
    } finally {
      setPosting(false);
    }
  };

  return (
    <Stack gap={5}>
      <Breadcrumbs
        items={[
          { label: 'Repositories', href: '/repos' },
          { label: detail.repositoryFullName, href: `/repos/${repoId}/prs` },
          { label: `#${prNumber}` },
        ]}
      />

      <Card>
        <Stack direction="row" justify="space-between" align="flex-start" wrap gap={4}>
          <Stack gap={2} style={{ maxWidth: 720 }}>
            <Stack direction="row" gap={2} align="center" wrap>
              <ReviewStatusBadge status={reviewing ? 'in_progress' : detail.reviewStatus} />
              <Badge tone="neutral">
                {detail.headBranch} → {detail.baseBranch}
              </Badge>
              <Text size="footnote" tone="secondary">
                by {detail.authorUsername}
              </Text>
              <Text size="footnote" tone="success">
                +{detail.additions}
              </Text>
              <Text size="footnote" tone="danger">
                -{detail.deletions}
              </Text>
            </Stack>
            <Heading level={1} size="title-2">
              #{prNumber} {detail.title}
            </Heading>
          </Stack>

          <Stack direction="row" gap={2} wrap>
            <Button
              variant="tinted"
              icon="play"
              loading={reviewing}
              onClick={handleRunAiReview}
            >
              {comments.length > 0 ? 'Re-run AI Review' : 'Run AI Review'}
            </Button>
            <Button
              disabled={approvedCount === 0 || !activeReviewId}
              loading={posting}
              icon="upload"
              onClick={() => setConfirmOpen(true)}
            >
              Post approved ({approvedCount})
            </Button>
          </Stack>
        </Stack>
      </Card>

      {reviewing && (
        <Callout tone="info" title={`AI review in progress (${jobState ?? 'queued'})`}>
          <Stack direction="row" gap={2} align="center">
            <Spinner size={16} />
            <Text size="footnote">
              Grok is analyzing the diff. Comments will appear automatically when ready.
            </Text>
          </Stack>
        </Callout>
      )}

      <div className="dg-review-split">
        <Stack gap={4}>
          <Heading level={2} size="title-3">
            Changed files ({detail.files.length})
          </Heading>
          {detail.files.length === 0 ? (
            <EmptyState
              icon="file"
              title="No diff lines available"
              description="This pull request has no text file changes."
            />
          ) : (
            detail.files.map((file) => (
              <Stack key={file.filename} gap={2}>
                {file.lines.length > 0 ? (
                  <DiffView filename={file.filename} lines={file.lines} />
                ) : (
                  <Card title={file.filename} subtitle="Binary or oversized diff omitted" />
                )}
              </Stack>
            ))
          )}
        </Stack>

        <div className="dg-review-rail">
          <Stack gap={4}>
            <Heading level={2} size="title-3">
              AI Comments ({comments.length})
            </Heading>

            <Callout tone="info" title="Review before posting">
              Only Approved or Edited comments are posted to GitHub.
            </Callout>

            <SegmentedControl
              label="Filter by severity"
              value={severityFilter}
              onChange={setSeverityFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'bug', label: 'Bug' },
                { value: 'security', label: 'Security' },
                { value: 'performance', label: 'Perf' },
                { value: 'style', label: 'Style' },
              ]}
            />

            {visibleComments.length === 0 ? (
              <EmptyState
                icon="check"
                title="No AI comments yet"
                description="Click Run AI Review to analyze this pull request with Grok."
              />
            ) : (
              <Stack gap={3}>
                {visibleComments.map((item) => {
                  const isEditing = editingId === item.id;
                  return (
                    <Card
                      key={item.id}
                      title={
                        <Stack direction="row" gap={2} align="center" wrap>
                          <SeverityBadge severity={item.severity} />
                          <Text size="footnote" tone="secondary">
                            {item.file}:{item.line}
                          </Text>
                        </Stack>
                      }
                      actions={<CommentStatusBadge status={item.status} />}
                    >
                      <Stack gap={3}>
                        {isEditing ? (
                          <Stack gap={2}>
                            <Textarea
                              label="Edit comment before posting"
                              value={draftText}
                              onChange={(e) => setDraftText(e.target.value)}
                              rows={3}
                            />
                            <Stack direction="row" gap={2}>
                              <Button size="sm" variant="tinted" onClick={() => saveEdit(item.id)}>
                                Save & Approve
                              </Button>
                              <Button size="sm" variant="gray" onClick={() => setEditingId(null)}>
                                Cancel
                              </Button>
                            </Stack>
                          </Stack>
                        ) : (
                          <Text size="subhead">{item.editedComment ?? item.comment}</Text>
                        )}

                        {item.suggestedFix && (
                          <CodeBlock language="typescript" code={item.suggestedFix} />
                        )}

                        {!isEditing && item.status !== 'posted' && (
                          <Stack direction="row" gap={2} wrap>
                            <Button
                              size="sm"
                              variant={item.status === 'approved' ? 'tinted' : 'gray'}
                              icon="check"
                              onClick={() => updateCommentStatus(item.id, 'approved')}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="gray"
                              icon="pencil"
                              onClick={() => startEdit(item)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              icon="xmark"
                              onClick={() => updateCommentStatus(item.id, 'rejected')}
                            >
                              Reject
                            </Button>
                          </Stack>
                        )}
                      </Stack>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </Stack>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        loading={posting}
        title={`Post ${approvedCount} comment(s) to GitHub?`}
        description={`Approved comments will be published as a pull request review on ${detail.repositoryFullName} #${prNumber}.`}
        confirmLabel="Post to GitHub"
        onConfirm={handlePostApproved}
        onCancel={() => setConfirmOpen(false)}
      />
    </Stack>
  );
}
