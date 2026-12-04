import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import { Model, Types } from 'mongoose';
import { GithubApiService } from '../../common/github/github-api.service';
import { EventsGateway } from '../events/events.gateway';
import { PullRequestsService } from '../pull-requests/pull-requests.service';
import {
  PullRequest,
  PullRequestDocument,
} from '../pull-requests/schemas/pull-request.schema';
import { RepositoriesService } from '../repositories/repositories.service';
import { SettingsService } from '../settings/settings.service';
import { UsersService } from '../users/users.service';
import { UpdateReviewCommentDto } from './dto/update-review-comment.dto';
import { buildGithubReviewBody } from './fix-prompt.helper';
import { AI_REVIEWS_QUEUE, AiReviewJobPayload } from './reviews.constants';
import { ReviewComment, ReviewCommentDocument } from './schemas/review-comment.schema';
import { Review, ReviewDocument } from './schemas/review.schema';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectQueue(AI_REVIEWS_QUEUE)
    private readonly reviewQueue: Queue<AiReviewJobPayload>,
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(ReviewComment.name)
    private readonly commentModel: Model<ReviewCommentDocument>,
    @InjectModel(PullRequest.name) private readonly prModel: Model<PullRequestDocument>,
    private readonly pullRequestsService: PullRequestsService,
    private readonly repositoriesService: RepositoriesService,
    private readonly usersService: UsersService,
    private readonly githubApi: GithubApiService,
    private readonly settingsService: SettingsService,
    private readonly eventsGateway: EventsGateway,
  ) {}

  async enqueueReview(
    userId: string,
    repoId: string,
    prNumber: number,
    options?: { autoPost?: boolean },
  ) {
    const prDetail = await this.pullRequestsService.getDetail(userId, repoId, prNumber);
    const settings = await this.settingsService.getOrCreate(userId);
    const autoPost = options?.autoPost ?? settings.autoApproveAndPost;

    const review = await this.reviewModel.create({
      userId: new Types.ObjectId(userId),
      repositoryId: new Types.ObjectId(repoId),
      pullRequestId: new Types.ObjectId(prDetail.id),
      prNumber,
      status: 'queued',
      modelUsed: settings.model,
      strictness: settings.strictness,
    });

    const job = await this.reviewQueue.add(
      'run-ai-review',
      {
        reviewId: review.id,
        userId,
        repoId,
        prNumber,
        autoPost,
      },
      {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );

    await this.reviewModel.updateOne({ _id: review._id }, { jobId: job.id });
    await this.prModel.updateOne(
      { _id: new Types.ObjectId(prDetail.id) },
      { reviewStatus: 'queued', lastReviewedSha: prDetail.headSha },
    );

    this.eventsGateway.emitReviewProgress(userId, {
      reviewId: review.id,
      repoId,
      repoName: prDetail.repositoryFullName,
      prNumber,
      prTitle: prDetail.title,
      stage: 'queued',
      timestamp: new Date().toISOString(),
    });

    return {
      reviewId: review.id,
      jobId: job.id,
      status: 'queued',
    };
  }

  async getStatus(userId: string, reviewId: string) {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const review = await this.reviewModel
      .findOne({ _id: new Types.ObjectId(reviewId), userId: new Types.ObjectId(userId) })
      .exec();

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    return {
      reviewId: review.id,
      status: review.status,
      errorMessage: review.errorMessage,
      durationMs: review.durationMs,
      commentCount: review.commentCount,
      modelUsed: review.modelUsed,
    };
  }

  async updateComment(
    userId: string,
    reviewId: string,
    commentId: string,
    dto: UpdateReviewCommentDto,
  ) {
    if (!Types.ObjectId.isValid(reviewId) || !Types.ObjectId.isValid(commentId)) {
      throw new NotFoundException('Review comment not found');
    }

    const comment = await this.commentModel
      .findOne({
        _id: new Types.ObjectId(commentId),
        reviewId: new Types.ObjectId(reviewId),
        userId: new Types.ObjectId(userId),
      })
      .exec();

    if (!comment) {
      throw new NotFoundException('Review comment not found');
    }

    if (comment.status === 'posted') {
      throw new BadRequestException('Cannot modify a comment that has already been posted');
    }

    if (dto.status === 'edited' && !dto.editedComment?.trim()) {
      throw new BadRequestException('editedComment is required when status is edited');
    }

    comment.status = dto.status;
    if (dto.status === 'edited' && dto.editedComment) {
      comment.editedComment = dto.editedComment.trim();
    }

    await comment.save();

    return {
      id: comment.id,
      reviewId: comment.reviewId.toString(),
      file: comment.file,
      line: comment.line,
      side: comment.side,
      severity: comment.severity,
      comment: comment.comment,
      suggestedFix: comment.suggestedFix,
      status: comment.status,
      editedComment: comment.editedComment,
    };
  }

  async postApprovedToGithub(userId: string, reviewId: string) {
    if (!Types.ObjectId.isValid(reviewId)) {
      throw new NotFoundException('Review not found');
    }

    const userObjectId = new Types.ObjectId(userId);
    const review = await this.reviewModel
      .findOne({ _id: new Types.ObjectId(reviewId), userId: userObjectId })
      .exec();

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    const approvedComments = await this.commentModel
      .find({
        reviewId: review._id,
        userId: userObjectId,
        status: { $in: ['approved', 'edited'] },
      })
      .exec();

    if (approvedComments.length === 0) {
      throw new BadRequestException(
        'No approved or edited comments to post. Approve at least one comment first.',
      );
    }

    const [repo, pr, token] = await Promise.all([
      this.repositoriesService.findOwnedRepo(userId, review.repositoryId.toString()),
      this.prModel
        .findOne({ _id: review.pullRequestId, userId: userObjectId })
        .exec(),
      this.usersService.getDecryptedGithubToken(userId),
    ]);

    if (!pr) {
      throw new NotFoundException('Pull request not found');
    }

    this.eventsGateway.emitReviewProgress(userId, {
      reviewId: review.id,
      repoId: review.repositoryId.toString(),
      repoName: repo.fullName,
      prNumber: review.prNumber,
      prTitle: pr.title,
      stage: 'posting',
      postedCount: approvedComments.length,
      timestamp: new Date().toISOString(),
    });

    const ghComments = approvedComments.map((item) => {
      const text = item.editedComment ?? item.comment;
      const fixBlock = item.suggestedFix
        ? `\n\nSuggested fix:\n\`\`\`suggestion\n${item.suggestedFix}\n\`\`\``
        : '';

      return {
        path: item.file,
        line: item.line,
        side: item.side,
        body: `**[${item.severity.toUpperCase()}]** ${text}${fixBlock}`,
      };
    });

    const reviewBody = buildGithubReviewBody({
      repoFullName: repo.fullName,
      prNumber: review.prNumber,
      prTitle: pr.title,
      headBranch: pr.headBranch,
      baseBranch: pr.baseBranch,
      comments: approvedComments,
    });

    const ghReview = await this.githubApi.createPullRequestReview(
      token,
      repo.owner,
      repo.name,
      review.prNumber,
      {
        commit_id: pr.headSha,
        event: 'COMMENT',
        body: reviewBody,
        comments: ghComments,
      },
    );

    const postedAt = new Date();
    const postedIds = approvedComments.map((c) => c._id);

    await this.commentModel.updateMany(
      { _id: { $in: postedIds } },
      { $set: { status: 'posted', postedAt } },
    );

    await this.reviewModel.updateOne(
      { _id: review._id },
      { $set: { postedToGithubAt: postedAt } },
    );

    await this.prModel.updateOne(
      { _id: pr._id },
      { $set: { reviewStatus: 'posted' } },
    );

    this.eventsGateway.emitReviewProgress(userId, {
      reviewId: review.id,
      repoId: review.repositoryId.toString(),
      repoName: repo.fullName,
      prNumber: review.prNumber,
      prTitle: pr.title,
      stage: 'posted',
      postedCount: approvedComments.length,
      timestamp: new Date().toISOString(),
    });

    return {
      reviewId: review.id,
      postedCount: approvedComments.length,
      githubReviewId: ghReview.id,
      githubReviewUrl: ghReview.html_url,
    };
  }
}
