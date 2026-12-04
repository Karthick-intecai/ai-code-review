'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  EmptyState,
  Grid,
  Heading,
  SearchField,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  toast,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import { Repository } from '@/types';

export default function RepositoriesPage() {
  const router = useRouter();
  const [repos, setRepos] = React.useState<Repository[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [syncing, setSyncing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [disconnectTarget, setDisconnectTarget] = React.useState<Repository | null>(null);

  const loadRepos = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<Repository[]>('/repositories');
      setRepos(data);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 401) {
        router.push('/login');
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load repositories');
    } finally {
      setLoading(false);
    }
  }, [router]);

  React.useEffect(() => {
    void loadRepos();
  }, [loadRepos]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const data = await apiFetch<Repository[]>('/repositories/sync', { method: 'POST' });
      setRepos(data);
      toast({
        title: 'Repositories synced',
        description: `${data.length} repositories up to date.`,
      });
    } catch (err) {
      toast({
        title: 'Sync failed',
        description: err instanceof Error ? err.message : 'Could not sync with GitHub.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos.filter((repo) => {
      if (filter === 'connected' && !repo.connected) return false;
      if (filter === 'disconnected' && repo.connected) return false;
      if (!q) return true;
      return (
        repo.fullName.toLowerCase().includes(q) ||
        repo.description.toLowerCase().includes(q) ||
        repo.language.toLowerCase().includes(q)
      );
    });
  }, [repos, query, filter]);

  const toggleConnect = async (repo: Repository) => {
    if (repo.connected) {
      setDisconnectTarget(repo);
      return;
    }
    try {
      const updated = await apiFetch<Repository>(`/repositories/${repo.id}/connect`, {
        method: 'PATCH',
      });
      setRepos((prev) => prev.map((r) => (r.id === repo.id ? updated : r)));
      toast({
        title: 'Repository connected',
        description: `${repo.fullName} is now ready for AI PR reviews.`,
      });
    } catch (err) {
      toast({
        title: 'Failed to connect',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const confirmDisconnect = async () => {
    if (!disconnectTarget) return;
    const target = disconnectTarget;
    setDisconnectTarget(null);
    try {
      const updated = await apiFetch<Repository>(`/repositories/${target.id}/disconnect`, {
        method: 'PATCH',
      });
      setRepos((prev) => prev.map((r) => (r.id === target.id ? updated : r)));
      toast({
        title: 'Repository disconnected',
        description: target.fullName,
      });
    } catch (err) {
      toast({
        title: 'Failed to disconnect',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  return (
    <Stack gap={5}>
      <Stack direction="row" justify="space-between" align="center" wrap gap={3}>
        <Stack gap={1}>
          <Heading level={1} size="title-1">
            Repositories
          </Heading>
          <Text tone="secondary" size="subhead">
            Connect GitHub repositories to review open pull requests
          </Text>
        </Stack>
        <Button
          variant="tinted"
          icon="download"
          loading={syncing}
          onClick={handleSync}
        >
          Sync from GitHub
        </Button>
      </Stack>

      <Stack direction="row" gap={3} align="center" wrap justify="space-between">
        <div style={{ flex: '1 1 260px', maxWidth: 420 }}>
          <SearchField
            placeholder="Search repositories or languages…"
            onSearch={(q) => setQuery(q)}
            onClear={() => setQuery('')}
          />
        </div>
        <SegmentedControl
          label="Connection status"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'connected', label: 'Connected' },
            { value: 'disconnected', label: 'Available' },
          ]}
        />
      </Stack>

      {error && (
        <Callout tone="danger" title="Could not load repositories">
          <Stack gap={2}>
            <Text size="footnote">{error}</Text>
            <div>
              <Button size="sm" variant="tinted" onClick={loadRepos}>
                Retry
              </Button>
            </div>
          </Stack>
        </Callout>
      )}

      {loading ? (
        <Grid min={300} gap={4}>
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Stack gap={3}>
                <Skeleton height={20} width="60%" />
                <Skeleton height={14} width="90%" />
                <Skeleton height={32} width="40%" />
              </Stack>
            </Card>
          ))}
        </Grid>
      ) : repos.length === 0 ? (
        <EmptyState
          icon="grid"
          title="No repositories synced yet"
          description="Sync your GitHub account to import repositories you can review."
          action={
            <Button icon="download" loading={syncing} onClick={handleSync}>
              Sync from GitHub
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="search"
          title="No repositories found"
          description="Try a different search query or switch the connection filter."
          action={
            <Button
              variant="tinted"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <Grid min={300} gap={4}>
          {filtered.map((repo) => (
            <Card
              key={repo.id}
              title={repo.fullName}
              subtitle={`${repo.language} · ${repo.openPrCount} open`}
              actions={
                <Badge tone={repo.connected ? 'success' : 'neutral'} dot>
                  {repo.connected ? 'Connected' : 'Available'}
                </Badge>
              }
            >
              <Stack gap={4}>
                <Text size="footnote" tone="secondary">
                  {repo.description || 'No description provided.'}
                </Text>

                <Stack direction="row" gap={2} align="center" justify="space-between" wrap>
                  <Badge tone="neutral">
                    {repo.private ? 'Private' : 'Public'}
                  </Badge>

                  <Stack direction="row" gap={2}>
                    {repo.connected && (
                      <Button
                        size="sm"
                        variant="tinted"
                        iconRight="chevronRight"
                        onClick={() => router.push(`/repos/${repo.id}/prs`)}
                      >
                        Pull Requests
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={repo.connected ? 'gray' : 'filled'}
                      onClick={() => toggleConnect(repo)}
                    >
                      {repo.connected ? 'Disconnect' : 'Connect'}
                    </Button>
                  </Stack>
                </Stack>
              </Stack>
            </Card>
          ))}
        </Grid>
      )}

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        tone="danger"
        title={`Disconnect '${disconnectTarget?.fullName ?? ''}'?`}
        description="Existing review history stays saved, but new pull requests will not be reviewed until you reconnect."
        confirmLabel="Disconnect"
        onConfirm={confirmDisconnect}
        onCancel={() => setDisconnectTarget(null)}
      />
    </Stack>
  );
}
