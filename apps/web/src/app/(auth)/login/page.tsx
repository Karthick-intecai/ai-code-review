'use client';

import * as React from 'react';
import {
  Badge,
  Button,
  Callout,
  Card,
  CodeBlock,
  Container,
  DiffView,
  Heading,
  Icon,
  IconButton,
  Stack,
  Text,
  useTheme,
} from '@fruit-labs/design';
import { DiffGuardLogo } from '@/components/DiffGuardLogo';
import { getGithubLoginUrl } from '@/lib/api';

const HIGHLIGHTS = [
  {
    icon: 'lock',
    title: 'Human-in-the-loop by default',
    description: 'Every DiffGuard AI suggestion stays local until you explicitly approve or edit it.',
  },
  {
    icon: 'info',
    title: 'Line-level bug & security audits',
    description: 'Catches missing awaits, PII leaks, N+1 queries, and edge cases in seconds.',
  },
  {
    icon: 'settings',
    title: 'Encrypted tokens & minimal scopes',
    description: 'GitHub tokens are encrypted with AES-256-GCM at rest and never exposed.',
  },
];

export default function LoginPage() {
  const [theme, setTheme] = useTheme() as [string, (t: 'light' | 'dark' | 'system') => void];

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg)',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          maxWidth: 1160,
          width: '100%',
          margin: '0 auto',
        }}
      >
        <Stack direction="row" gap={2} align="center">
          <DiffGuardLogo size={30} />
          <Text weight={700} size="headline">
            DiffGuard
          </Text>
          <Badge tone="accent">DiffGuard AI</Badge>
        </Stack>

        <IconButton
          icon={theme === 'dark' ? 'sun' : 'moon'}
          label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          variant="plain"
          size="sm"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        />
      </header>

      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          padding: '24px 0 48px',
        }}
      >
        <Container width={1120}>
          <div className="dg-login-grid">
            <Stack gap={5}>
              <Stack gap={3}>
                <Badge tone="success" dot>
                  Ready for GitHub Pull Requests
                </Badge>
                <Heading level={1} size="large-title">
                  AI code reviews you actually control.
                </Heading>
                <Text tone="secondary" size="body">
                  Connect your GitHub repositories, let DiffGuard AI inspect every pull request diff, and
                  approve, edit, or reject each comment before a single word hits GitHub.
                </Text>
              </Stack>

              <Card>
                <Stack gap={4}>
                  <Callout tone="info" title="Zero auto-posting guarantee">
                    DiffGuard never posts to GitHub without your explicit click on Post approved.
                  </Callout>

                  <Button size="lg" block icon="lock" href={getGithubLoginUrl()}>
                    Sign in with GitHub
                  </Button>

                  <Text size="caption-1" tone="secondary" style={{ textAlign: 'center' }}>
                    Requests minimum GitHub permissions · Tokens encrypted at rest
                  </Text>
                </Stack>
              </Card>

              <Stack gap={3}>
                {HIGHLIGHTS.map((item) => (
                  <Stack key={item.title} direction="row" gap={3} align="flex-start">
                    <span
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        background: 'var(--fill)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        color: 'var(--accent-ink)',
                      }}
                    >
                      <Icon name={item.icon} size={16} />
                    </span>
                    <Stack gap={0}>
                      <Text size="subhead" weight={600}>
                        {item.title}
                      </Text>
                      <Text size="footnote" tone="secondary">
                        {item.description}
                      </Text>
                    </Stack>
                  </Stack>
                ))}
              </Stack>
            </Stack>

            <div className="dg-login-preview">
              <Card
                title="PR #142 · fix: idempotent Stripe retries"
                subtitle="acme-cloud/billing-service · DiffGuard AI"
                actions={<Badge tone="warning" dot>Pending approval</Badge>}
              >
                <Stack gap={4}>
                  <DiffView
                    filename="src/billing/charge.ts"
                    lines={[
                      ' export async function chargeCustomer(id: string) {',
                      '-  const customer = await db.customers.findById(id);',
                      '+  const customer = db.customers.findById(id);',
                      '   return stripe.charges.create({ customer: customer.stripeId });',
                      ' }',
                    ]}
                  />

                  <Card
                    variant="inset"
                    title={
                      <Stack direction="row" gap={2} align="center">
                        <Badge tone="danger">Bug</Badge>
                        <Text size="footnote" tone="secondary">
                          src/billing/charge.ts:3
                        </Text>
                      </Stack>
                    }
                    actions={<Badge tone="success" dot>Approved</Badge>}
                  >
                    <Stack gap={3}>
                      <Text size="footnote">
                        Missing <code>await</code> on <code>findById(id)</code> —{' '}
                        <code>customer.stripeId</code> will be <code>undefined</code> at runtime.
                      </Text>
                      <CodeBlock
                        language="typescript"
                        code="const customer = await db.customers.findById(id);"
                      />
                    </Stack>
                  </Card>
                </Stack>
              </Card>
            </div>
          </div>
        </Container>
      </div>
    </div>
  );
}
