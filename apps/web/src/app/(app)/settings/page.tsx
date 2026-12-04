'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  Card,
  Container,
  Heading,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  TagInput,
  Text,
  toast,
  useTheme,
} from '@fruit-labs/design';
import { ApiError, apiFetch } from '@/lib/api';
import { AI_MODELS, DUMMY_SETTINGS } from '@/lib/dummy-data';
import { ReviewStrictness, UserSettings } from '@/types';

export default function SettingsPage() {
  const router = useRouter();
  const [theme, setTheme] = useTheme() as [string, (t: 'light' | 'dark' | 'system') => void];
  const [settings, setSettings] = React.useState<UserSettings>(DUMMY_SETTINGS);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    apiFetch<UserSettings>('/settings')
      .then((data) => {
        if (!cancelled) setSettings(data);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.statusCode === 401) {
          router.push('/login');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<UserSettings>('/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      });
      setSettings(updated);
      toast({
        title: 'Settings saved',
        description: `Model: ${updated.model} · Strictness: ${updated.strictness}`,
      });
    } catch (err) {
      toast({
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Container width={720}>
        <Stack gap={4}>
          <Skeleton height={32} width="40%" />
          <Skeleton height={240} />
        </Stack>
      </Container>
    );
  }

  return (
    <Container width={720}>
      <form onSubmit={handleSave}>
        <Stack gap={5}>
          <Stack gap={1}>
            <Heading level={1} size="title-1">
              Settings
            </Heading>
            <Text tone="secondary" size="subhead">
              Configure your DiffGuard AI reviewer, strictness, and ignored file patterns
            </Text>
          </Stack>

          <Card title="AI Reviewer" subtitle="DiffGuard AI provider configuration">
            <Stack gap={4}>
              <Select
                label="Model"
                searchable
                hint="Uses your configured LLM_BASE_URL and LLM_DEFAULT_MODEL from .env."
                value={settings.model}
                onChange={(val) => setSettings((prev) => ({ ...prev, model: String(val) }))}
                options={AI_MODELS}
              />

              <Stack gap={2}>
                <Text size="footnote" weight={600}>
                  Review strictness
                </Text>
                <SegmentedControl
                  label="Review strictness"
                  value={settings.strictness}
                  onChange={(val) =>
                    setSettings((prev) => ({
                      ...prev,
                      strictness: val as ReviewStrictness,
                    }))
                  }
                  options={[
                    { value: 'relaxed', label: 'Relaxed (Bugs & Security)' },
                    { value: 'balanced', label: 'Balanced' },
                    { value: 'strict', label: 'Strict (Includes Style)' },
                  ]}
                />
              </Stack>

              <TagInput
                label="Ignored file patterns"
                hint="Glob patterns skipped before sending diffs to DiffGuard AI."
                placeholder="Add glob pattern (e.g. *.snap)"
                value={settings.ignoredPatterns}
                onChange={(tags) =>
                  setSettings((prev) => ({ ...prev, ignoredPatterns: tags }))
                }
                suggestions={['*.lock', 'dist/**', 'build/**', '*.min.js', 'coverage/**', '*.generated.ts']}
              />

              <Switch
                label="Auto-queue review when a pull request opens"
                showLabel
                hint="Requires a GitHub webhook pointing to /api/webhooks/github."
                checked={settings.autoQueueOnOpen}
                onChange={(checked) =>
                  setSettings((prev) => ({ ...prev, autoQueueOnOpen: checked }))
                }
              />

              <Switch
                label="Auto-approve and post comments to GitHub automatically"
                showLabel
                hint="When enabled, DiffGuard AI automatically approves all findings and posts them (with the Copyable AI Agent Fix Prompt) to the GitHub PR."
                checked={settings.autoApproveAndPost}
                onChange={(checked) =>
                  setSettings((prev) => ({
                    ...prev,
                    autoApproveAndPost: checked,
                    autoQueueOnOpen: checked ? true : prev.autoQueueOnOpen,
                  }))
                }
              />
            </Stack>
          </Card>

          <Card title="Appearance" subtitle="Light and dark mode">
            <Switch
              label="Dark mode"
              showLabel
              checked={theme === 'dark'}
              onChange={(checked) => setTheme(checked ? 'dark' : 'light')}
            />
          </Card>

          <Stack direction="row" justify="flex-end">
            <Button type="submit" icon="check" loading={saving}>
              Save settings
            </Button>
          </Stack>
        </Stack>
      </form>
    </Container>
  );
}
