import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GithubApiService } from '../../common/github/github-api.service';
import {
  PullRequest,
  PullRequestDocument,
} from '../pull-requests/schemas/pull-request.schema';
import {
  Repository,
  RepositoryDocument,
} from '../repositories/schemas/repository.schema';
import {
  UserSettings,
  UserSettingsDocument,
} from '../settings/schemas/user-settings.schema';
import { UsersService } from '../users/users.service';
import { ReviewsService } from './reviews.service';

const POLL_INTERVAL_MS = 30_000;

@Injectable()
export class PrWatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrWatcherService.name);
  private intervalHandle?: NodeJS.Timeout;
  private initialTimeoutHandle?: NodeJS.Timeout;
  private isScanning = false;

  constructor(
    @InjectModel(UserSettings.name)
    private readonly settingsModel: Model<UserSettingsDocument>,
    @InjectModel(Repository.name)
    private readonly repoModel: Model<RepositoryDocument>,
    @InjectModel(PullRequest.name)
    private readonly prModel: Model<PullRequestDocument>,
    private readonly usersService: UsersService,
    private readonly githubApi: GithubApiService,
    private readonly reviewsService: ReviewsService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;

    this.initialTimeoutHandle = setTimeout(() => {
      void this.scanOpenPullRequests();
    }, 5_000);

    this.intervalHandle = setInterval(() => {
      void this.scanOpenPullRequests();
    }, POLL_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.initialTimeoutHandle) clearTimeout(this.initialTimeoutHandle);
    if (this.intervalHandle) clearInterval(this.intervalHandle);
  }

  async scanOpenPullRequests() {
    if (this.isScanning) return;
    this.isScanning = true;

    try {
      const autoUsers = await this.settingsModel
        .find({ $or: [{ autoQueueOnOpen: true }, { autoApproveAndPost: true }] })
        .exec();

      for (const settings of autoUsers) {
        const userId = settings.userId.toString();
        const repos = await this.repoModel
          .find({ userId: settings.userId, connected: true })
          .exec();

        if (repos.length === 0) continue;

        let token: string;
        try {
          token = await this.usersService.getDecryptedGithubToken(userId);
        } catch {
          continue;
        }

        for (const repo of repos) {
          try {
            const openPrs = await this.githubApi.listPullRequests(
              token,
              repo.owner,
              repo.name,
              'open',
            );

            for (const ghPr of openPrs) {
              const existingPr = await this.prModel
                .findOne({
                  userId: settings.userId,
                  repositoryId: new Types.ObjectId(repo.id),
                  number: ghPr.number,
                })
                .exec();

              const alreadyInProgress =
                existingPr?.reviewStatus === 'queued' ||
                existingPr?.reviewStatus === 'in_progress';
              const alreadyReviewedSha =
                existingPr?.lastReviewedSha === ghPr.head.sha;

              if (alreadyInProgress || alreadyReviewedSha) {
                continue;
              }

              this.logger.log(
                `Auto-queueing PR #${ghPr.number} (${repo.fullName}) [autoPost=${settings.autoApproveAndPost}]`,
              );

              await this.reviewsService.enqueueReview(userId, repo.id, ghPr.number, {
                autoPost: settings.autoApproveAndPost,
              });
            }
          } catch (err) {
            this.logger.warn(
              `PR watcher failed for ${repo.fullName}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }
    } finally {
      this.isScanning = false;
    }
  }
}
