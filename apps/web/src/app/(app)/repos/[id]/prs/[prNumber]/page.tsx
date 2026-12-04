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
  CopyButton,
  DiffView,
  EmptyState,
  Grid,
  Heading,
  Modal,
  SegmentedControl,
  Skeleton,
  Spinner,
  Stack,
  StatTile,
  Text,
  Textarea,
  toast,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import { useReviewSocket, useReviewSocketContext } from '@/lib/use-review-socket';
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

function buildAgentFixPrompt(
  detail: PullRequestDetail,
  comments: ReviewComment[],
): string {
  const actionable = comments.filter((c) => c.status !== 'rejected');
  if (actionable.length === 0) return '';

  const lines = [
    `Fix the following ${actionable.length} code review issue(s) found by DiffGuard AI in ${detail.repositoryFullName} PR #${detail.number} ("${detail.title}", branch \`${detail.headBranch}\` -> \`${detail.baseBranch}\`):`,
    '',
  ];

  actionable.forEach((c, idx) => {
    const body = c.editedComment ?? c.comment;
    lines.push(`${idx + 1}. [${c.severity.toUpperCase()}] \`${c.file}:${c.line}\``);
    lines.push(`   - Issue: ${body}`);
    if (c.suggestedFix) {
      lines.push(`   - Suggested fix: \`${c.suggestedFix}\``);
    }
    lines.push('');
  });

  lines.push(
    'Apply minimal, clean fixes for each item above, preserve existing behavior and formatting, and verify tests/builds pass.',
  );

  return lines.join('\n');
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
  const [bulkApproving, setBulkApproving] = React.useState(false);
  const [jobState, setJobState] = React.useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = React.useState<string>('all');
  const [selectedFile, setSelectedFile] = React.useState<string>('all');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draftText, setDraftText] = React.useState('');
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [promptModalOpen, setPromptModalOpen] = React.useState(false);
  const { liveEvents } = useReviewSocketContext();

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

  useReviewSocket((event) => {
    if (event.repoId !== repoId || event.prNumber !== prNumber) return;
    if (
      event.stage === 'queued' ||
      event.stage === 'processing' ||
      event.stage === 'approving' ||
      event.stage === 'posting'
    ) {
      setReviewing(true);
      setJobState(event.stage);
    } else if (event.stage === 'reviewed' || event.stage === 'posted') {
      setReviewing(false);
      setJobState(null);
      void loadDetail();
    } else if (event.stage === 'failed') {
      setReviewing(false);
      setJobState(null);
    }
  });

  const handleRunAiReview = async () => {
    setReviewing(true);
    setJobState('queued');
    try {
      const res = await apiFetch<EnqueueReviewResponse>(
        `/repositories/${repoId}/pull-requests/${prNumber}/reviews`,
        { method: 'POST' },
      );

      toast({
        title: 'DiffGuard AI review queued',
        description: 'Analyzing the pull request diff in the background.',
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
              title: 'DiffGuard AI review completed',
              description: `${statusRes.commentCount ?? 0} comment(s) generated.`,
            });
            await loadDetail();
            return;
          }

          if (statusRes.status === 'failed') {
            setReviewing(false);
            setJobState(null);
            toast({
              title: 'DiffGuard AI review failed',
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

  const activeLiveEvent = liveEvents.find(
    (ev) =>
      ev.repoId === repoId &&
      ev.prNumber === prNumber &&
      (ev.stage === 'queued' ||
        ev.stage === 'processing' ||
        ev.stage === 'approving' ||
        ev.stage === 'posting'),
  );

  const isReviewRunning =
    reviewing ||
    detail.reviewStatus === 'queued' ||
    detail.reviewStatus === 'in_progress' ||
    Boolean(activeLiveEvent);

  const activeStageLabel =
    jobState ?? activeLiveEvent?.stage ?? (detail.reviewStatus === 'queued' ? 'queued' : 'processing');

  const approvedCount = comments.filter(
    (c) => c.status === 'approved' || c.status === 'edited',
  ).length;
  const pendingComments = comments.filter((c) => c.status === 'pending');
  const criticalCount = comments.filter(
    (c) => c.severity === 'bug' || c.severity === 'security',
  ).length;

  const visibleFiles =
    selectedFile === 'all'
      ? detail.files
      : detail.files.filter((f) => f.filename === selectedFile);

  const visibleComments = comments.filter((c) =>
    severityFilter === 'all' ? true : c.severity === (severityFilter as CommentSeverity),
  );

  const agentFixPrompt = buildAgentFixPrompt(detail, comments);

  const handleCopyPrompt = async () => {
    if (!agentFixPrompt) return;
    try {
      await navigator.clipboard.writeText(agentFixPrompt);
      toast({
        title: 'Fix prompt copied',
        description: 'Paste into your AI coding agent to apply all fixes.',
      });
    } catch {
      setPromptModalOpen(true);
    }
  };

  const handleApproveAll = async () => {
    if (!activeReviewId || pendingComments.length === 0) return;
    setBulkApproving(true);
    try {
      const updatedList = await Promise.all(
        pendingComments.map((c) =>
          apiFetch<ReviewComment>(`/reviews/${activeReviewId}/comments/${c.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'approved' }),
          }),
        ),
      );
      const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
      setComments((prev) => prev.map((c) => updatedMap.get(c.id) ?? c));
      toast({
        title: `Approved ${updatedList.length} comment(s)`,
      });
    } catch (err) {
      toast({
        title: 'Bulk approve failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApproveAndPostAll = async () => {
    if (!activeReviewId) return;
    setBulkApproving(true);
    try {
      if (pendingComments.length > 0) {
        await Promise.all(
          pendingComments.map((c) =>
            apiFetch<ReviewComment>(`/reviews/${activeReviewId}/comments/${c.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'approved' }),
            }),
          ),
        );
      }
      const result = await apiFetch<PostReviewResponse>(
        `/reviews/${activeReviewId}/post`,
        { method: 'POST' },
      );
      toast({
        title: 'Approved & posted to GitHub',
        description: `${result.postedCount} comment(s) published on PR #${prNumber}.`,
      });
      await loadDetail();
    } catch (err) {
      toast({
        title: 'Approve & post failed',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBulkApproving(false);
    }
  };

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
          <Stack gap={2} style={{ maxWidth: 680 }}>
            <Stack direction="row" gap={2} align="center" wrap>
              <ReviewStatusBadge status={isReviewRunning ? 'in_progress' : detail.reviewStatus} />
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
            {agentFixPrompt && (
              <Button
                variant="gray"
                icon="copy"
                onClick={() => setPromptModalOpen(true)}
              >
                AI Fix Prompt
              </Button>
            )}
            <Button
              variant="tinted"
              icon="play"
              loading={isReviewRunning}
              disabled={isReviewRunning}
              onClick={handleRunAiReview}
            >
              {isReviewRunning
                ? 'Reviewing…'
                : comments.length > 0
                  ? 'Re-run AI Review'
                  : 'Run AI Review'}
            </Button>
            {pendingComments.length > 0 && activeReviewId && (
              <Button
                variant="tinted"
                icon="check"
                loading={bulkApproving}
                disabled={isReviewRunning || posting}
                onClick={handleApproveAndPostAll}
              >
                Approve & Post All
              </Button>
            )}
            <Button
              disabled={approvedCount === 0 || !activeReviewId || isReviewRunning}
              loading={posting}
              icon="upload"
              onClick={() => setConfirmOpen(true)}
            >
              Post approved ({approvedCount})
            </Button>
          </Stack>
        </Stack>
      </Card>

      <Grid min={180} gap={3}>
        <StatTile label="Changed files" value={detail.files.length} />
        <StatTile label="AI findings" value={comments.length} />
        <StatTile
          label="Bugs & Security"
          value={criticalCount}
          good={criticalCount === 0}
        />
        <StatTile
          label="Ready to post"
          value={approvedCount}
          footnote="Approved or edited"
        />
      </Grid>

      {isReviewRunning && (
        <Callout tone="info" title={`DiffGuard AI review in progress (${activeStageLabel})`}>
          <Stack direction="row" gap={2} align="center">
            <Spinner size={16} />
            <Text size="footnote">
              DiffGuard AI is analyzing the diff. Comments will appear automatically when ready.
            </Text>
          </Stack>
        </Callout>
      )}

      <div className="dg-review-split">
        <Stack gap={4}>
          <Stack direction="row" justify="space-between" align="center" wrap gap={2}>
            <Heading level={2} size="title-3">
              Changed files ({detail.files.length})
            </Heading>
            {detail.files.length > 1 && (
              <Stack direction="row" gap={1} wrap>
                <Button
                  size="sm"
                  variant={selectedFile === 'all' ? 'tinted' : 'gray'}
                  onClick={() => setSelectedFile('all')}
                >
                  All files
                </Button>
                {detail.files.slice(0, 4).map((f) => (
                  <Button
                    key={f.filename}
                    size="sm"
                    variant={selectedFile === f.filename ? 'tinted' : 'gray'}
                    onClick={() => setSelectedFile(f.filename)}
                  >
                    {f.filename.split('/').pop()}
                  </Button>
                ))}
              </Stack>
            )}
          </Stack>

          {visibleFiles.length === 0 ? (
            <EmptyState
              icon="file"
              title="No diff lines available"
              description="This pull request has no text file changes."
            />
          ) : (
            visibleFiles.map((file) => (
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
            <Stack direction="row" justify="space-between" align="center" wrap gap={2}>
              <Heading level={2} size="title-3">
                AI Comments ({comments.length})
              </Heading>
              <Stack direction="row" gap={2}>
                {pendingComments.length > 0 && (
                  <Button
                    size="sm"
                    variant="tinted"
                    icon="check"
                    loading={bulkApproving}
                    onClick={handleApproveAll}
                  >
                    Approve all
                  </Button>
                )}
                {agentFixPrompt && (
                  <Button size="sm" variant="gray" icon="copy" onClick={handleCopyPrompt}>
                    Copy fix prompt
                  </Button>
                )}
              </Stack>
            </Stack>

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
                description="Click Run AI Review to analyze this pull request with DiffGuard AI."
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

      <Modal
        open={promptModalOpen}
        onClose={() => setPromptModalOpen(false)}
        title="AI Agent Fix Prompt"
        description="Copy this prompt into your AI coding agent to fix all active review issues."
        size="lg"
      >
        <Stack gap={4}>
          <CodeBlock language="markdown" code={agentFixPrompt} />
          <Stack direction="row" justify="flex-end" gap={2}>
            <CopyButton text={agentFixPrompt} label="Copy prompt" variant="tinted" />
            <Button variant="gray" onClick={() => setPromptModalOpen(false)}>
              Close
            </Button>
          </Stack>
        </Stack>
      </Modal>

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
