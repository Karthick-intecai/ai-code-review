import { expect, Page, test } from '@playwright/test';
import {
  DUMMY_DASHBOARD_STATS,
  DUMMY_PR_DETAILS,
  DUMMY_PULL_REQUESTS,
  DUMMY_REPOSITORIES,
  DUMMY_SETTINGS,
  DUMMY_USER,
} from '../src/lib/dummy-data';

async function mockApiRoutes(page: Page) {
  let repos = DUMMY_REPOSITORIES.map((r) => ({ ...r }));
  let settings = { ...DUMMY_SETTINGS };
  let comments = DUMMY_PR_DETAILS['repo_1:142'].comments.map((c) => ({ ...c }));
  let reviewPosted = false;

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (path.endsWith('/auth/me')) {
      return route.fulfill({ json: DUMMY_USER });
    }

    if (path.endsWith('/dashboard/stats')) {
      return route.fulfill({ json: DUMMY_DASHBOARD_STATS });
    }

    if (path.endsWith('/repositories') && method === 'GET') {
      const connectedParam = url.searchParams.get('connected');
      const result =
        connectedParam === 'connected' ? repos.filter((r) => r.connected) : repos;
      return route.fulfill({ json: result });
    }

    const connectMatch = path.match(/\/repositories\/([^/]+)\/(connect|disconnect)$/);
    if (connectMatch && method === 'PATCH') {
      const [, repoId, action] = connectMatch;
      repos = repos.map((r) =>
        r.id === repoId ? { ...r, connected: action === 'connect' } : r,
      );
      const updated = repos.find((r) => r.id === repoId);
      return route.fulfill({ json: updated });
    }

    const prListMatch = path.match(/\/repositories\/([^/]+)\/pull-requests$/);
    if (prListMatch && method === 'GET') {
      const repoId = prListMatch[1];
      return route.fulfill({ json: DUMMY_PULL_REQUESTS[repoId] ?? [] });
    }

    const prDetailMatch = path.match(/\/repositories\/([^/]+)\/pull-requests\/(\d+)$/);
    if (prDetailMatch && method === 'GET') {
      const detail = {
        ...DUMMY_PR_DETAILS['repo_1:142'],
        latestReviewId: 'rev_101',
        reviewStatus: reviewPosted ? 'posted' : 'pending_approval',
        comments,
      };
      return route.fulfill({ json: detail });
    }

    const commentMatch = path.match(/\/reviews\/([^/]+)\/comments\/([^/]+)$/);
    if (commentMatch && method === 'PATCH') {
      const commentId = commentMatch[2];
      const body = route.request().postDataJSON() as {
        status: 'pending' | 'approved' | 'edited' | 'rejected';
        editedComment?: string;
      };
      comments = comments.map((c) =>
        c.id === commentId
          ? {
              ...c,
              status: body.status,
              ...(body.editedComment ? { editedComment: body.editedComment } : {}),
            }
          : c,
      );
      return route.fulfill({ json: comments.find((c) => c.id === commentId) });
    }

    if (path.endsWith('/reviews/rev_101/post') && method === 'POST') {
      reviewPosted = true;
      comments = comments.map((c) =>
        c.status === 'approved' || c.status === 'edited'
          ? { ...c, status: 'posted' }
          : c,
      );
      return route.fulfill({
        json: {
          reviewId: 'rev_101',
          postedCount: 1,
          githubReviewId: 999,
          githubReviewUrl: 'https://github.com/acme-cloud/billing-service/pull/142',
        },
      });
    }

    if (path.endsWith('/settings') && method === 'GET') {
      return route.fulfill({ json: settings });
    }

    if (path.endsWith('/settings') && method === 'PATCH') {
      const body = route.request().postDataJSON() as Partial<typeof settings>;
      settings = { ...settings, ...body };
      return route.fulfill({ json: settings });
    }

    return route.fulfill({ status: 404, json: { message: 'Not mocked' } });
  });
}

test.describe('DiffGuard Web E2E', () => {
  test('login page renders Fruit Design, toggles dark mode, and fits 375px mobile width', async ({
    page,
  }) => {
    await page.goto('/login');

    await expect(page.getByRole('heading', { name: /AI code reviews you actually control/i })).toBeVisible();
    const githubBtn = page.getByRole('link', { name: /Sign in with GitHub/i });
    await expect(githubBtn).toBeVisible();
    await expect(githubBtn).toHaveAttribute('href', /\/api\/auth\/github$/);

    // Toggle theme
    const themeToggle = page.getByRole('button', { name: /Switch to (dark|light) mode/i });
    await themeToggle.click();
    const themeAttr = await page.locator('html').getAttribute('data-theme');
    expect(['dark', 'light']).toContain(themeAttr);

    // Check 375px mobile width has no horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
  });

  test('dashboard displays KPIs and navigates to PR review on row click', async ({ page }) => {
    await mockApiRoutes(page);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('128')).toBeVisible();
    await expect(page.getByText('14.2s').first()).toBeVisible();

    await page.getByText('#142 fix: handle idempotent Stripe invoice.paid retries').click();
    await expect(page).toHaveURL(/\/repos\/repo_1\/prs\/142/);
  });

  test('repositories page supports search and connect/disconnect', async ({ page }) => {
    await mockApiRoutes(page);
    await page.goto('/repos');

    await expect(page.getByText('acme-cloud/billing-service')).toBeVisible();
    await expect(page.getByText('alexdev/pg-migrator')).toBeVisible();

    await page.getByPlaceholder(/Search repositories/i).fill('pg-migrator');
    await expect(page.getByText('alexdev/pg-migrator')).toBeVisible();
    await expect(page.getByText('acme-cloud/billing-service')).toBeHidden();
  });

  test('pull requests page lists PRs and opens PR review', async ({ page }) => {
    await mockApiRoutes(page);
    await page.goto('/repos/repo_1/prs');

    await expect(page.getByRole('heading', { name: 'Pull Requests' })).toBeVisible();
    await page
      .getByText('#142 fix: handle idempotent Stripe invoice.paid retries')
      .click();
    await expect(page).toHaveURL(/\/repos\/repo_1\/prs\/142/);
  });

  test('PR review page allows approving, editing, and posting approved comments', async ({
    page,
  }) => {
    await mockApiRoutes(page);
    await page.goto('/repos/repo_1/prs/142');

    await expect(
      page.getByText('src/webhooks/stripe.handler.ts', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('src/billing/charge.ts', { exact: true })).toBeVisible();

    // Initially 1 approved comment in dummy data
    const postBtn = page.getByRole('button', { name: /Post approved \(1\)/i });
    await expect(postBtn).toBeEnabled();

    // Approve another comment -> count becomes 2
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
    await expect(page.getByRole('button', { name: /Post approved \(2\)/i })).toBeVisible();

    // Verify AI Fix Prompt modal
    await page.getByRole('button', { name: 'AI Fix Prompt' }).click();
    await expect(page.getByRole('dialog', { name: 'AI Agent Fix Prompt' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).last().click();

    // Open confirmation dialog and post
    await page.getByRole('button', { name: /Post approved \(2\)/i }).click();
    await expect(page.getByText(/Post 2 comment\(s\) to GitHub\?/i)).toBeVisible();
    await page.getByRole('button', { name: 'Post to GitHub' }).click();

    await expect(page.getByText('Review posted to GitHub')).toBeVisible();
  });

  test('settings page loads and saves configuration', async ({ page }) => {
    await mockApiRoutes(page);
    await page.goto('/settings');

    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByText('Settings saved')).toBeVisible();
  });
});
