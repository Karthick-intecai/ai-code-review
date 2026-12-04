import { Inject, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Job } from 'bullmq';
import { Model, Types } from 'mongoose';
import { GithubApiService } from '../../common/github/github-api.service';
import { EventsGateway } from '../events/events.gateway';
import { LLM_PROVIDER, LlmProvider } from '../llm/llm.types';
import { DiffParserService } from '../pull-requests/diff-parser.service';
import {
  PullRequest,
  PullRequestDocument,
} from '../pull-requests/schemas/pull-request.schema';
import { RepositoriesService } from '../repositories/repositories.service';
import { SettingsService } from '../settings/settings.service';
import { UsersService } from '../users/users.service';
import { AiReviewJobPayload, AI_REVIEWS_QUEUE } from './reviews.constants';
import { ReviewsService } from './reviews.service';
import { ReviewComment, ReviewCommentDocument } from './schemas/review-comment.schema';
import { Review, ReviewDocument } from './schemas/review.schema';

function matchesGlob(filename: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*');
  const regex = new RegExp(`^${escaped}$`);
  const basename = filename.split('/').pop() ?? filename;
  return regex.test(filename) || regex.test(basename);
}

@Processor(AI_REVIEWS_QUEUE)
export class ReviewsProcessor extends WorkerHost {
  private readonly logger = new Logger(ReviewsProcessor.name);

  constructor(
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(ReviewComment.name)
    private readonly commentModel: Model<ReviewCommentDocument>,
    @InjectModel(PullRequest.name) private readonly prModel: Model<PullRequestDocument>,
    private readonly repositoriesService: RepositoriesService,
    private readonly usersService: UsersService,
    private readonly githubApi: GithubApiService,
    private readonly diffParser: DiffParserService,
    private readonly settingsService: SettingsService,
    private readonly reviewsService: ReviewsService,
    private readonly eventsGateway: EventsGateway,
    @Inject(LLM_PROVIDER) private readonly llmProvider: LlmProvider,
  ) {
    super();
  }

  async process(job: Job<AiReviewJobPayload>): Promise<void> {
    const { reviewId, userId, repoId, prNumber, autoPost } = job.data;
    const startedAt = Date.now();

    const review = await this.reviewModel.findById(reviewId).exec();
    if (!review) {
      this.logger.warn(`Review ${reviewId} not found, skipping job ${job.id}`);
      return;
    }

    await this.reviewModel.updateOne(
      { _id: review._id },
      { status: 'processing', startedAt: new Date(startedAt) },
    );
    await this.prModel.updateOne(
      { _id: review.pullRequestId },
      { reviewStatus: 'in_progress' },
    );

    let repoFullName: string | undefined;
    let prTitle: string | undefined;

    try {
      const repo = await this.repositoriesService.findOwnedRepo(userId, repoId);
      repoFullName = repo.fullName;
      const token = await this.usersService.getDecryptedGithubToken(userId);
      const settings = await this.settingsService.getOrCreate(userId);

      const [ghPr, ghFiles] = await Promise.all([
        this.githubApi.getPullRequest(token, repo.owner, repo.name, prNumber),
        this.githubApi.listPullRequestFiles(token, repo.owner, repo.name, prNumber),
      ]);
      prTitle = ghPr.title;

      this.eventsGateway.emitReviewProgress(userId, {
        reviewId,
        repoId,
        repoName: repoFullName,
        prNumber,
        prTitle,
        stage: 'processing',
        timestamp: new Date().toISOString(),
      });

      const parsedFiles = this.diffParser.parseFiles(ghFiles);
      const reviewableFiles = parsedFiles.filter(
        (file) =>
          file.lines.length > 0 &&
          !settings.ignoredPatterns.some((pattern) => matchesGlob(file.filename, pattern)),
      );

      const aiComments =
        reviewableFiles.length === 0
          ? []
          : await this.llmProvider.reviewDiff({
              prTitle: ghPr.title,
              prNumber,
              baseBranch: ghPr.base.ref,
              headBranch: ghPr.head.ref,
              model: settings.model,
              strictness: settings.strictness,
              files: reviewableFiles.map((f) => ({
                filename: f.filename,
                status: f.status,
                lines: f.lines,
                validRightLines: f.validRightLines,
              })),
            });

      const initialStatus = autoPost ? 'approved' : 'pending';
      if (aiComments.length > 0) {
        await this.commentModel.insertMany(
          aiComments.map((item) => ({
            userId: new Types.ObjectId(userId),
            reviewId: review._id,
            pullRequestId: review.pullRequestId,
            file: item.file,
            line: item.line,
            side: 'RIGHT',
            severity: item.severity,
            comment: item.comment,
            suggestedFix: item.suggestedFix,
            status: initialStatus,
          })),
        );
      }

      const durationMs = Date.now() - startedAt;
      await this.reviewModel.updateOne(
        { _id: review._id },
        {
          status: 'completed',
          modelUsed: settings.model,
          strictness: settings.strictness,
          commentCount: aiComments.length,
          durationMs,
          completedAt: new Date(),
        },
      );

      await this.prModel.updateOne(
        { _id: review.pullRequestId },
        {
          reviewStatus: 'pending_approval',
          commentCount: aiComments.length,
        },
      );

      this.eventsGateway.emitReviewProgress(userId, {
        reviewId,
        repoId,
        repoName: repoFullName,
        prNumber,
        prTitle,
        stage: autoPost && aiComments.length > 0 ? 'approving' : 'reviewed',
        commentCount: aiComments.length,
        timestamp: new Date().toISOString(),
      });

      if (autoPost && aiComments.length > 0) {
        await this.reviewsService.postApprovedToGithub(userId, reviewId);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI review job failed';
      this.logger.error(`Review ${reviewId} failed: ${message}`);

      const maxAttempts = job.opts.attempts ?? 1;
      const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;

      if (isFinalAttempt) {
        await this.reviewModel.updateOne(
          { _id: review._id },
          {
            status: 'failed',
            errorMessage: message,
            completedAt: new Date(),
          },
        );
        await this.prModel.updateOne(
          { _id: review.pullRequestId },
          { reviewStatus: 'failed' },
        );

        this.eventsGateway.emitReviewProgress(userId, {
          reviewId,
          repoId,
          repoName: repoFullName,
          prNumber,
          prTitle,
          stage: 'failed',
          errorMessage: message,
          timestamp: new Date().toISOString(),
        });
      }
      throw err;
    }
  }
}
