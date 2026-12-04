import { BadGatewayException, Injectable, UnauthorizedException } from '@nestjs/common';

export interface GithubRepoResponse {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  language: string | null;
  description: string | null;
  open_issues_count: number;
  owner: {
    login: string;
  };
}

export interface GithubPullRequestResponse {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  merged_at: string | null;
  html_url: string;
  updated_at: string;
  additions?: number;
  deletions?: number;
  user: {
    login: string;
    avatar_url?: string;
  } | null;
  head: {
    ref: string;
    sha: string;
  };
  base: {
    ref: string;
  };
}

export interface GithubPrFileResponse {
  filename: string;
  status: 'added' | 'modified' | 'removed' | 'renamed' | 'copied' | 'changed' | 'unchanged';
  additions: number;
  deletions: number;
  patch?: string;
}

@Injectable()
export class GithubApiService {
  private readonly baseUrl = 'https://api.github.com';

  async request<T>(token: string, path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'DiffGuard-App',
        ...(init?.headers ?? {}),
      },
    });

    if (response.status === 401) {
      throw new UnauthorizedException('GitHub token expired or revoked. Please sign in again.');
    }

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new BadGatewayException(
        `GitHub API error (${response.status}): ${text || response.statusText}`,
      );
    }

    return (await response.json()) as T;
  }

  listUserRepos(token: string, page = 1, perPage = 50): Promise<GithubRepoResponse[]> {
    return this.request<GithubRepoResponse[]>(
      token,
      `/user/repos?sort=updated&per_page=${perPage}&page=${page}&affiliation=owner,collaborator,organization_member`,
    );
  }

  listPullRequests(
    token: string,
    owner: string,
    repo: string,
    state: 'open' | 'closed' | 'all' = 'open',
  ): Promise<GithubPullRequestResponse[]> {
    return this.request<GithubPullRequestResponse[]>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&per_page=30`,
    );
  }

  getPullRequest(
    token: string,
    owner: string,
    repo: string,
    prNumber: number,
  ): Promise<GithubPullRequestResponse> {
    return this.request<GithubPullRequestResponse>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}`,
    );
  }

  listPullRequestFiles(
    token: string,
    owner: string,
    repo: string,
    prNumber: number,
  ): Promise<GithubPrFileResponse[]> {
    return this.request<GithubPrFileResponse[]>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/files?per_page=100`,
    );
  }

  createPullRequestReview(
    token: string,
    owner: string,
    repo: string,
    prNumber: number,
    payload: {
      commit_id: string;
      body: string;
      event: 'COMMENT';
      comments: Array<{
        path: string;
        line: number;
        side: 'RIGHT' | 'LEFT';
        body: string;
      }>;
    },
  ): Promise<{ id: number; html_url: string }> {
    return this.request<{ id: number; html_url: string }>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/reviews`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
    );
  }
}
