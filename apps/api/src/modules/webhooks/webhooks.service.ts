import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHmac, timingSafeEqual } from 'crypto';
import { Model } from 'mongoose';
import { Repository, RepositoryDocument } from '../repositories/schemas/repository.schema';
import { ReviewsService } from '../reviews/reviews.service';
import { SettingsService } from '../settings/settings.service';

export interface GithubPrWebhookPayload {
  action?: string;
  number?: number;
  repository?: {
    id?: number;
    full_name?: string;
  };
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectModel(Repository.name)
    private readonly repoModel: Model<RepositoryDocument>,
    private readonly settingsService: SettingsService,
    private readonly reviewsService: ReviewsService,
    private readonly configService: ConfigService,
  ) {}

  verifySignature(rawBody: Buffer | undefined, signatureHeader?: string) {
    const secret = this.configService.get<string>('GITHUB_WEBHOOK_SECRET')?.trim();
    if (!secret) {
      return;
    }

    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
      throw new UnauthorizedException('Invalid GitHub webhook signature');
    }

    const expected = `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signatureHeader, 'utf8');

    if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
      throw new UnauthorizedException('GitHub webhook signature mismatch');
    }
  }

  async handleGithubEvent(event: string, payload: GithubPrWebhookPayload) {
    if (event !== 'pull_request') {
      return { ignored: true, reason: `Unsupported event: ${event}` };
    }

    if (!payload.action || !['opened', 'synchronize', 'reopened'].includes(payload.action)) {
      return { ignored: true, reason: `Ignored PR action: ${payload.action ?? 'none'}` };
    }

    const githubRepoId = payload.repository?.id;
    const prNumber = payload.number;
    if (!githubRepoId || !prNumber) {
      return { ignored: true, reason: 'Missing repository id or PR number' };
    }

    const connectedRepos = await this.repoModel
      .find({ githubRepoId, connected: true })
      .exec();

    const enqueued: Array<{ repoId: string; reviewId: string; autoPost: boolean }> = [];

    for (const repo of connectedRepos) {
      const userId = repo.userId.toString();
      const settings = await this.settingsService.getOrCreate(userId);

      if (!settings.autoQueueOnOpen && !settings.autoApproveAndPost) {
        continue;
      }

      try {
        const res = await this.reviewsService.enqueueReview(userId, repo.id, prNumber, {
          autoPost: settings.autoApproveAndPost,
        });
        enqueued.push({
          repoId: repo.id,
          reviewId: res.reviewId,
          autoPost: settings.autoApproveAndPost,
        });
      } catch (err) {
        this.logger.error(
          `Failed to auto-queue PR #${prNumber} for repo ${repo.fullName}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      processed: true,
      enqueuedCount: enqueued.length,
      enqueued,
    };
  }
}
