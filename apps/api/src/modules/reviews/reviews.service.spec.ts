import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ReviewsService } from './reviews.service';

describe('ReviewsService (Comment Triage & GitHub Posting)', () => {
  const userId = new Types.ObjectId().toString();
  const reviewId = new Types.ObjectId().toString();
  const repoId = new Types.ObjectId().toString();
  const prId = new Types.ObjectId().toString();

  function createService(overrides: {
    reviewDoc?: unknown;
    approvedComments?: unknown[];
    commentDoc?: unknown;
  }) {
    const reviewModel = {
      findOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(
          overrides.reviewDoc ?? {
            _id: new Types.ObjectId(reviewId),
            id: reviewId,
            repositoryId: new Types.ObjectId(repoId),
            pullRequestId: new Types.ObjectId(prId),
            prNumber: 142,
          },
        ),
      }),
      updateOne: jest.fn().mockResolvedValue({}),
    };

    const commentModel = {
      findOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(overrides.commentDoc ?? null),
      }),
      find: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(overrides.approvedComments ?? []),
      }),
      updateMany: jest.fn().mockResolvedValue({}),
    };

    const prModel = {
      findOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: new Types.ObjectId(prId),
          headSha: 'abc123def',
        }),
      }),
      updateOne: jest.fn().mockResolvedValue({}),
    };

    const repositoriesService = {
      findOwnedRepo: jest.fn().mockResolvedValue({
        owner: 'acme-cloud',
        name: 'billing-service',
      }),
    };

    const usersService = {
      getDecryptedGithubToken: jest.fn().mockResolvedValue('gho_test_token'),
    };

    const githubApi = {
      createPullRequestReview: jest.fn().mockResolvedValue({
        id: 777,
        html_url: 'https://github.com/acme-cloud/billing-service/pull/142#pullrequestreview-777',
      }),
    };

    const eventsGateway = {
      emitReviewProgress: jest.fn(),
    };

    const service = new ReviewsService(
      {} as never,
      reviewModel as never,
      commentModel as never,
      prModel as never,
      {} as never,
      repositoriesService as never,
      usersService as never,
      githubApi as never,
      {} as never,
      eventsGateway as never,
    );

    return { service, githubApi, commentModel, reviewModel, prModel };
  }

  it('refuses to post when zero comments are approved or edited', async () => {
    const { service, githubApi } = createService({ approvedComments: [] });

    await expect(service.postApprovedToGithub(userId, reviewId)).rejects.toThrow(
      BadRequestException,
    );
    expect(githubApi.createPullRequestReview).not.toHaveBeenCalled();
  });

  it('posts only approved and edited comments to GitHub and marks them posted', async () => {
    const c1Id = new Types.ObjectId();
    const c2Id = new Types.ObjectId();
    const { service, githubApi, commentModel, prModel } = createService({
      approvedComments: [
        {
          _id: c1Id,
          file: 'src/charge.ts',
          line: 12,
          side: 'RIGHT',
          severity: 'bug',
          comment: 'Original bug comment',
          suggestedFix: 'await findById(id);',
          status: 'approved',
        },
        {
          _id: c2Id,
          file: 'src/webhook.ts',
          line: 8,
          side: 'RIGHT',
          severity: 'security',
          comment: 'Original security comment',
          editedComment: 'Edited: Do not log PII.',
          status: 'edited',
        },
      ],
    });

    const result = await service.postApprovedToGithub(userId, reviewId);

    expect(commentModel.find).toHaveBeenCalledWith({
      reviewId: new Types.ObjectId(reviewId),
      userId: new Types.ObjectId(userId),
      status: { $in: ['approved', 'edited'] },
    });

    expect(githubApi.createPullRequestReview).toHaveBeenCalledWith(
      'gho_test_token',
      'acme-cloud',
      'billing-service',
      142,
      expect.objectContaining({
        commit_id: 'abc123def',
        event: 'COMMENT',
        body: expect.stringContaining('Copyable AI Agent Fix Prompt'),
        comments: [
          {
            path: 'src/charge.ts',
            line: 12,
            side: 'RIGHT',
            body: '**[BUG]** Original bug comment\n\nSuggested fix:\n```suggestion\nawait findById(id);\n```',
          },
          {
            path: 'src/webhook.ts',
            line: 8,
            side: 'RIGHT',
            body: '**[SECURITY]** Edited: Do not log PII.',
          },
        ],
      }),
    );

    expect(commentModel.updateMany).toHaveBeenCalled();
    expect(prModel.updateOne).toHaveBeenCalledWith(
      { _id: new Types.ObjectId(prId) },
      { $set: { reviewStatus: 'posted' } },
    );
    expect(result.postedCount).toBe(2);
    expect(result.githubReviewId).toBe(777);
  });

  it('blocks modifying an already-posted comment', async () => {
    const commentId = new Types.ObjectId().toString();
    const { service } = createService({
      commentDoc: {
        _id: new Types.ObjectId(commentId),
        status: 'posted',
      },
    });

    await expect(
      service.updateComment(userId, reviewId, commentId, { status: 'rejected' }),
    ).rejects.toThrow(BadRequestException);
  });
});
