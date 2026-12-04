'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Badge,
  BarChart,
  Button,
  Callout,
  Card,
  DonutChart,
  EmptyState,
  Grid,
  Heading,
  Skeleton,
  Spinner,
  Stack,
  StatTile,
  Table,
  Text,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import { ReviewProgressEvent, useReviewSocket } from '@/lib/use-review-socket';
import { ReviewStatusBadge } from '@/components/StatusBadges';
import { DashboardStats } from '@/types';

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = React.useState<DashboardStats | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [liveEvents, setLiveEvents] = React.useState<ReviewProgressEvent[]>([]);

  const loadStats = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DashboardStats>('/dashboard/stats');
      setStats(data);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 401) {
        router.push('/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load dashboard stats');
    } finally {
      setLoading(false);
    }
  }, [router]);

  React.useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useReviewSocket((event) => {
    setLiveEvents((prev) => [
      event,
      ...prev.filter((e) => e.reviewId !== event.reviewId),
    ].slice(0, 5));

    if (event.stage === 'reviewed' || event.stage === 'posted' || event.stage === 'failed') {
      void loadStats();
    }
  });

  if (loading) {
    return (
      <Stack gap={5}>
        <Skeleton height={32} width="30%" />
        <Grid min={220} gap={3}>
          <Skeleton height={110} />
          <Skeleton height={110} />
          <Skeleton height={110} />
          <Skeleton height={110} />
        </Grid>
        <Grid min={300} gap={4}>
          <Skeleton height={260} />
          <Skeleton height={260} />
        </Grid>
      </Stack>
    );
  }

  if (error || !stats) {
    return (
      <Callout tone="danger" title="Could not load dashboard">
        <Stack gap={2}>
          <Text size="footnote">{error ?? 'Unexpected error loading dashboard metrics.'}</Text>
          <div>
            <Button size="sm" variant="tinted" onClick={loadStats}>
              Retry
            </Button>
          </div>
        </Stack>
      </Callout>
    );
  }

  const totalIssues = stats.issuesBySeverity.reduce((acc, item) => acc + item.count, 0);

  return (
    <Stack gap={6}>
      <Stack direction="row" justify="space-between" align="center" wrap gap={3}>
        <Stack gap={1}>
          <Heading level={1} size="title-1">
            Dashboard
          </Heading>
          <Text tone="secondary" size="subhead">
            Live pull request review metrics across your connected repositories
          </Text>
        </Stack>
        <Button icon="grid" variant="tinted" onClick={() => router.push('/repos')}>
          Manage repositories
        </Button>
      </Stack>

      <Grid min={220} gap={3}>
        <StatTile
          label="PRs reviewed"
          value={stats.totalPrsReviewed}
          delta={stats.prsReviewedDelta}
          footnote="Completed AI reviews"
        />
        <StatTile
          label="Pending approval"
          value={stats.pendingApprovalCount}
          footnote="Comments awaiting review"
        />
        <StatTile
          label="Avg. review time"
          value={`${stats.averageReviewTimeSec}s`}
          delta={stats.averageReviewTimeDelta}
          footnote="DiffGuard AI turnaround"
        />
        <StatTile
          label="Approval rate"
          value={`${stats.approvalRatePct}%`}
          footnote="Approved or edited before post"
        />
      </Grid>

      {liveEvents.length > 0 && (
        <Card title="Live Review Stream" subtitle="Real-time PR review, approval, and posting status">
          <Stack gap={2}>
            {liveEvents.map((ev) => (
              <Stack
                key={ev.reviewId}
                direction="row"
                justify="space-between"
                align="center"
                wrap
                gap={2}
              >
                <Stack direction="row" gap={2} align="center">
                  {(ev.stage === 'queued' ||
                    ev.stage === 'processing' ||
                    ev.stage === 'approving' ||
                    ev.stage === 'posting') && <Spinner size={14} />}
                  <Text size="footnote" weight={600}>
                    {ev.repoName ?? 'Repository'} #{ev.prNumber}
                  </Text>
                  {ev.prTitle && (
                    <Text size="footnote" tone="secondary">
                      {ev.prTitle}
                    </Text>
                  )}
                </Stack>
                <Badge
                  tone={
                    ev.stage === 'posted'
                      ? 'success'
                      : ev.stage === 'failed'
                        ? 'danger'
                        : ev.stage === 'reviewed'
                          ? 'warning'
                          : 'accent'
                  }
                  dot
                >
                  {ev.stage}
                </Badge>
              </Stack>
            ))}
          </Stack>
        </Card>
      )}

      {stats.recentReviews.length === 0 ? (
        <EmptyState
          icon="chart"
          title="No AI reviews run yet"
          description="Connect a GitHub repository and run your first DiffGuard AI review on a pull request."
          action={
            <Button icon="grid" onClick={() => router.push('/repos')}>
              Browse repositories
            </Button>
          }
        />
      ) : (
        <>
          <Grid min={300} gap={4}>
            <DonutChart
              title="Issues by severity"
              centerValue={totalIssues}
              centerLabel="Total issues"
              data={stats.issuesBySeverity.map((item) => ({
                label: item.label,
                value: item.count,
              }))}
              allowTable
            />
            <BarChart
              title="Weekly findings"
              subtitle="Last 7 days by severity"
              stacked
              labels={stats.weeklyActivity.labels}
              series={[
                { name: 'Bug', data: stats.weeklyActivity.bugs },
                { name: 'Security', data: stats.weeklyActivity.security },
                { name: 'Performance', data: stats.weeklyActivity.performance },
                { name: 'Style', data: stats.weeklyActivity.style },
              ]}
              allowTable
            />
          </Grid>

          <Table
            caption="Recent reviews"
            rowKey="id"
            rows={stats.recentReviews}
            onRowClick={(row) => router.push(`/repos/${row.repoId}/prs/${row.prNumber}`)}
            columns={[
              {
                key: 'prTitle',
                header: 'Pull Request',
                render: (row) => (
                  <Stack gap={0}>
                    <Text weight={600}>
                      #{row.prNumber} {row.prTitle}
                    </Text>
                    <Text size="footnote" tone="secondary">
                      {row.repoName}
                    </Text>
                  </Stack>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (row) => <ReviewStatusBadge status={row.status} />,
              },
              {
                key: 'issuesFound',
                header: 'Issues',
                align: 'right',
                sortable: true,
                render: (row) => <Text>{row.issuesFound}</Text>,
              },
              {
                key: 'durationSec',
                header: 'Duration',
                align: 'right',
                sortable: true,
                render: (row) => <Text tone="secondary">{row.durationSec}s</Text>,
              },
            ]}
          />
        </>
      )}
    </Stack>
  );
}
