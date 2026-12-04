'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AppHeader,
  Avatar,
  IconButton,
  Menu,
  Sidebar,
  Stack,
  useTheme,
} from '@fruit-labs/design';
import { DiffGuardLogo } from './DiffGuardLogo';
import { apiFetch } from '@/lib/api';
import { ReviewSocketProvider } from '@/lib/use-review-socket';
import { DUMMY_USER } from '@/lib/dummy-data';
import { Repository, User } from '@/types';

const NAV_LINKS = [
  { label: 'Dashboard', href: '/dashboard', icon: 'chart' },
  { label: 'Repositories', href: '/repos', icon: 'grid' },
  { label: 'Settings', href: '/settings', icon: 'settings' },
];

const REPO_COLORS = ['var(--fruit-blueberry)', 'var(--fruit-kiwi)', 'var(--fruit-grape)'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [theme, setTheme] = useTheme() as [string, (t: 'light' | 'dark' | 'system') => void];
  const [user, setUser] = React.useState<User>(DUMMY_USER);
  const [connectedRepos, setConnectedRepos] = React.useState<Repository[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    apiFetch<User>('/auth/me')
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        // Keep fallback if unauthenticated or offline
      });
    apiFetch<Repository[]>('/repositories?connected=connected')
      .then((repos) => {
        if (!cancelled) setConnectedRepos(repos.slice(0, 4));
      })
      .catch(() => {
        // Ignore if unauthenticated
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore if offline
    }
    router.push('/login');
  };

  return (
    <ReviewSocketProvider>
      <div className="dg-shell">
      <div style={{ padding: '12px 12px 0' }}>
        <AppHeader
          brand="DiffGuard"
          brandHref="/dashboard"
          logo={<DiffGuardLogo />}
          links={NAV_LINKS.map((item) => ({
            label: item.label,
            href: item.href,
            active: pathname === item.href || pathname.startsWith(`${item.href}/`),
            onClick: () => router.push(item.href),
          }))}
        >
          <Stack direction="row" gap={2} align="center">
            <IconButton
              icon={theme === 'dark' ? 'sun' : 'moon'}
              label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              variant="plain"
              size="sm"
              onClick={toggleTheme}
            />
            <div className="dg-mobile-only">
              <Menu
                trigger={
                  <IconButton icon="menu" label="Navigation menu" variant="plain" size="sm" />
                }
                items={[
                  ...NAV_LINKS.map((item) => ({
                    label: item.label,
                    onSelect: () => router.push(item.href),
                  })),
                  {
                    label: 'Sign out',
                    onSelect: handleLogout,
                  },
                ]}
              />
            </div>
            <div className="dg-desktop-only">
              <Menu
                trigger={
                  <button
                    type="button"
                    aria-label="Account menu"
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                  >
                    <Avatar name={user.displayName} src={user.avatarUrl} size={32} />
                  </button>
                }
                items={[
                  {
                    label: `@${user.username}`,
                    disabled: true,
                  },
                  {
                    label: 'Settings',
                    icon: 'settings',
                    onSelect: () => router.push('/settings'),
                  },
                  {
                    label: 'Sign out',
                    icon: 'logout',
                    onSelect: handleLogout,
                  },
                ]}
              />
            </div>
          </Stack>
        </AppHeader>
      </div>

      <div className="dg-workspace">
        <aside className="dg-sidebar-wrap">
          <Sidebar
            glass
            label="Main navigation"
            sections={[
              {
                title: 'Workspace',
                items: NAV_LINKS.map((item) => ({
                  label: item.label,
                  icon: item.icon,
                  href: item.href,
                  active: pathname === item.href || pathname.startsWith(`${item.href}/`),
                  onClick: () => router.push(item.href),
                })),
              },
              {
                title: 'Quick access',
                items: connectedRepos.map((repo, idx) => ({
                  label: repo.name,
                  color: REPO_COLORS[idx % REPO_COLORS.length],
                  count: repo.openPrCount,
                  href: `/repos/${repo.id}/prs`,
                  active: pathname.startsWith(`/repos/${repo.id}`),
                  onClick: () => router.push(`/repos/${repo.id}/prs`),
                })),
              },
            ]}
          />
        </aside>

        <main className="dg-main">{children}</main>
      </div>
    </div>
    </ReviewSocketProvider>
  );
}
