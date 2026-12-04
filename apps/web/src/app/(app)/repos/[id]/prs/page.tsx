'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Breadcrumbs,
  Button,
  Callout,
  EmptyState,
  Heading,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import { useReviewSocket } from '@/lib/use-review-socket';
import { ReviewStatusBadge } from '@/components/StatusBadges';
import { PullRequest, ReviewStatus } from '@/types';

export default function PullRequestsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const repoId = params.id;

  const [prs, setPrs] = React.useState<PullRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState('all');

  const loadPrs = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<PullRequest[]>(
        `/repositories/${repoId}/pull-requests?state=open`,
      );
      setPrs(data);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 401) {
        router.push('/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load pull requests');
    } finally {
      setLoading(false);
    }
  }, [repoId, router]);

  React.useEffect(() => {
    void loadPrs();
  }, [loadPrs]);

  useReviewSocket((event) => {
    if (event.repoId !== repoId) return;
    const statusMap: Record<string, ReviewStatus> = {
      queued: 'queued',
      processing: 'in_progress',
      reviewed: 'pending_approval',
      approving: 'in_progress',
      posting: 'in_progress',
      posted: 'posted',
      failed: 'failed',
    };
    const nextStatus = statusMap[event.stage];
    if (!nextStatus) return;

    setPrs((prev) =>
      prev.map((pr) =>
        pr.number === event.prNumber
          ? {
              ...pr,
              reviewStatus: nextStatus,
              commentCount: event.commentCount ?? pr.commentCount,
            }
          : pr,
      ),
    );
  });

  const filteredPrs = React.useMemo(() => {
    if (statusFilter === 'all') return prs;
    return prs.filter((pr) => pr.reviewStatus === statusFilter);
  }, [prs, statusFilter]);

  return (
    <Stack gap={5}>
      <Breadcrumbs
        items={[
          { label: 'Repositories', href: '/repos' },
          { label: 'Pull Requests' },
        ]}
      />

      <Stack direction="row" justify="space-between" align="center" wrap gap={3}>
        <Stack gap={1}>
          <Heading level={1} size="title-1">
            Pull Requests
          </Heading>
          <Text tone="secondary" size="subhead">
            Open pull requests and AI review status
          </Text>
        </Stack>
        <Button variant="tinted" icon="download" onClick={loadPrs}>
          Refresh
        </Button>
      </Stack>

      <SegmentedControl
        label="Filter by review status"
        value={statusFilter}
        onChange={setStatusFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'pending_approval', label: 'Pending approval' },
          { value: 'in_progress', label: 'Reviewing' },
          { value: 'posted', label: 'Posted' },
          { value: 'not_reviewed', label: 'Not reviewed' },
        ]}
      />

      {error && (
        <Callout tone="danger" title="Could not load pull requests">
          <Stack gap={2}>
            <Text size="footnote">{error}</Text>
            <div>
              <Button size="sm" variant="tinted" onClick={loadPrs}>
                Retry
              </Button>
            </div>
          </Stack>
        </Callout>
      )}

      {loading ? (
        <Stack gap={3}>
          <Skeleton height={56} />
          <Skeleton height={56} />
          <Skeleton height={56} />
        </Stack>
      ) : filteredPrs.length === 0 ? (
        <EmptyState
          icon="file"
          title="No pull requests found"
          description="No open pull requests match the selected review status."
          action={
            statusFilter !== 'all' ? (
              <Button variant="tinted" onClick={() => setStatusFilter('all')}>
                Show all PRs
              </Button>
            ) : (
              <Button variant="tinted" onClick={() => router.push('/repos')}>
                Back to repositories
              </Button>
            )
          }
        />
      ) : (
        <Table
          rowKey="id"
          rows={filteredPrs}
          onRowClick={(row) => router.push(`/repos/${repoId}/prs/${row.number}`)}
          columns={[
            {
              key: 'title',
              header: 'Pull Request',
              render: (row) => (
                <Stack gap={0}>
                  <Text weight={600}>
                    #{row.number} {row.title}
                  </Text>
                  <Text size="footnote" tone="secondary">
                    {row.authorUsername} · {row.headBranch} → {row.baseBranch}
                  </Text>
                </Stack>
              ),
            },
            {
              key: 'reviewStatus',
              header: 'Review Status',
              render: (row) => <ReviewStatusBadge status={row.reviewStatus} />,
            },
            {
              key: 'diff',
              header: 'Changes',
              align: 'right',
              render: (row) => (
                <Stack direction="row" gap={2} justify="flex-end">
                  <Text tone="success" size="footnote">
                    +{row.additions}
                  </Text>
                  <Text tone="danger" size="footnote">
                    -{row.deletions}
                  </Text>
                </Stack>
              ),
            },
            {
              key: 'commentCount',
              header: 'Comments',
              align: 'right',
              sortable: true,
              render: (row) => <Text>{row.commentCount}</Text>,
            },
          ]}
        />
      )}
    </Stack>
  );
}
