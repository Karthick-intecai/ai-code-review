import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GithubApiService } from '../../common/github/github-api.service';
import { RepositoriesService } from '../repositories/repositories.service';
import { ReviewComment, ReviewCommentDocument } from '../reviews/schemas/review-comment.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';
import { UsersService } from '../users/users.service';
import { DiffParserService } from './diff-parser.service';
import { PullRequest, PullRequestDocument } from './schemas/pull-request.schema';

@Injectable()
export class PullRequestsService {
  constructor(
    @InjectModel(PullRequest.name)
    private readonly prModel: Model<PullRequestDocument>,
    @InjectModel(Review.name)
    private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(ReviewComment.name)
    private readonly commentModel: Model<ReviewCommentDocument>,
    private readonly repositoriesService: RepositoriesService,
    private readonly usersService: UsersService,
    private readonly githubApi: GithubApiService,
    private readonly diffParser: DiffParserService,
  ) {}

  async list(
    userId: string,
    repoId: string,
    state: 'open' | 'closed' | 'all' = 'open',
  ) {
    const repo = await this.repositoriesService.findOwnedRepo(userId, repoId);
    const token = await this.usersService.getDecryptedGithubToken(userId);
    const ghPrs = await this.githubApi.listPullRequests(token, repo.owner, repo.name, state);

    const userObjectId = new Types.ObjectId(userId);
    const repoObjectId = new Types.ObjectId(repo.id);

    const ops = ghPrs.map((pr) => ({
      updateOne: {
        filter: { userId: userObjectId, repositoryId: repoObjectId, number: pr.number },
        update: {
          $set: {
            githubPrId: pr.id,
            title: pr.title,
            authorUsername: pr.user?.login ?? 'unknown',
            authorAvatarUrl: pr.user?.avatar_url,
            state: (pr.merged_at ? 'merged' : pr.state) as 'open' | 'closed' | 'merged',
            headSha: pr.head.sha,
            baseBranch: pr.base.ref,
            headBranch: pr.head.ref,
            htmlUrl: pr.html_url,
            additions: pr.additions ?? 0,
            deletions: pr.deletions ?? 0,
            lastSyncedAt: new Date(),
          },
          $setOnInsert: {
            userId: userObjectId,
            repositoryId: repoObjectId,
            number: pr.number,
            reviewStatus: 'not_reviewed' as const,
            commentCount: 0,
          },
        },
        upsert: true,
      },
    }));

    if (ops.length > 0) {
      await this.prModel.bulkWrite(ops);
    }

    const queryFilter: Record<string, unknown> = {
      userId: userObjectId,
      repositoryId: repoObjectId,
    };
    if (state !== 'all') {
      queryFilter.state = state === 'open' ? 'open' : { $in: ['closed', 'merged'] };
    }

    const docs = await this.prModel.find(queryFilter).sort({ number: -1 }).exec();
    return docs.map((doc) => this.serialize(doc));
  }

  async getDetail(userId: string, repoId: string, prNumber: number) {
    const repo = await this.repositoriesService.findOwnedRepo(userId, repoId);
    const token = await this.usersService.getDecryptedGithubToken(userId);

    const [ghPr, ghFiles] = await Promise.all([
      this.githubApi.getPullRequest(token, repo.owner, repo.name, prNumber),
      this.githubApi.listPullRequestFiles(token, repo.owner, repo.name, prNumber),
    ]);

    const userObjectId = new Types.ObjectId(userId);
    const repoObjectId = new Types.ObjectId(repo.id);

    const prDoc = await this.prModel
      .findOneAndUpdate(
        { userId: userObjectId, repositoryId: repoObjectId, number: prNumber },
        {
          $set: {
            githubPrId: ghPr.id,
            title: ghPr.title,
            authorUsername: ghPr.user?.login ?? 'unknown',
            authorAvatarUrl: ghPr.user?.avatar_url,
            state: ghPr.merged_at ? 'merged' : ghPr.state,
            headSha: ghPr.head.sha,
            baseBranch: ghPr.base.ref,
            headBranch: ghPr.head.ref,
            htmlUrl: ghPr.html_url,
            additions: ghPr.additions ?? 0,
            deletions: ghPr.deletions ?? 0,
            lastSyncedAt: new Date(),
          },
          $setOnInsert: {
            userId: userObjectId,
            repositoryId: repoObjectId,
            number: prNumber,
            reviewStatus: 'not_reviewed' as const,
            commentCount: 0,
          },
        },
        { new: true, upsert: true },
      )
      .exec();

    const files = this.diffParser.parseFiles(ghFiles);

    const latestReview = await this.reviewModel
      .findOne({ userId: userObjectId, pullRequestId: prDoc._id })
      .sort({ createdAt: -1 })
      .exec();

    const comments = latestReview
      ? await this.commentModel
          .find({ userId: userObjectId, reviewId: latestReview._id })
          .sort({ file: 1, line: 1 })
          .exec()
      : [];

    return {
      ...this.serialize(prDoc),
      repositoryFullName: repo.fullName,
      latestReviewId: latestReview?.id,
      modelUsed: latestReview?.modelUsed,
      reviewDurationMs: latestReview?.durationMs,
      files,
      comments: comments.map((c) => ({
        id: c.id,
        reviewId: c.reviewId.toString(),
        file: c.file,
        line: c.line,
        side: c.side,
        severity: c.severity,
        comment: c.comment,
        suggestedFix: c.suggestedFix,
        status: c.status,
        editedComment: c.editedComment,
      })),
    };
  }

  private serialize(pr: PullRequestDocument) {
    return {
      id: pr.id,
      repositoryId: pr.repositoryId.toString(),
      number: pr.number,
      title: pr.title,
      authorUsername: pr.authorUsername,
      authorAvatarUrl: pr.authorAvatarUrl,
      state: pr.state,
      headBranch: pr.headBranch,
      baseBranch: pr.baseBranch,
      headSha: pr.headSha,
      htmlUrl: pr.htmlUrl,
      reviewStatus: pr.reviewStatus,
      commentCount: pr.commentCount,
      additions: pr.additions,
      deletions: pr.deletions,
      updatedAt: (pr as unknown as { updatedAt?: Date }).updatedAt?.toISOString() ?? new Date().toISOString(),
    };
  }
}
