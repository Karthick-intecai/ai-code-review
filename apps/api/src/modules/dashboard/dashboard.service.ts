import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AiCommentSeverity } from '../llm/llm.types';
import {
  PullRequest,
  PullRequestDocument,
} from '../pull-requests/schemas/pull-request.schema';
import {
  Repository,
  RepositoryDocument,
} from '../repositories/schemas/repository.schema';
import {
  ReviewComment,
  ReviewCommentDocument,
} from '../reviews/schemas/review-comment.schema';
import { Review, ReviewDocument } from '../reviews/schemas/review.schema';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(ReviewComment.name)
    private readonly commentModel: Model<ReviewCommentDocument>,
    @InjectModel(PullRequest.name) private readonly prModel: Model<PullRequestDocument>,
    @InjectModel(Repository.name) private readonly repoModel: Model<RepositoryDocument>,
  ) {}

  async getStats(userId: string) {
    const userObjectId = new Types.ObjectId(userId);

    const [
      completedReviews,
      pendingApprovalCount,
      severityAgg,
      triagedCounts,
      recentReviewDocs,
    ] = await Promise.all([
      this.reviewModel
        .find({ userId: userObjectId, status: 'completed' })
        .select('durationMs')
        .exec(),
      this.commentModel
        .countDocuments({ userId: userObjectId, status: 'pending' })
        .exec(),
      this.commentModel
        .aggregate<{ _id: AiCommentSeverity; count: number }>([
          { $match: { userId: userObjectId } },
          { $group: { _id: '$severity', count: { $sum: 1 } } },
        ])
        .exec(),
      this.commentModel
        .aggregate<{ _id: string; count: number }>([
          { $match: { userId: userObjectId, status: { $ne: 'pending' } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
        .exec(),
      this.reviewModel
        .find({ userId: userObjectId })
        .sort({ createdAt: -1 })
        .limit(10)
        .exec(),
    ]);

    const totalPrsReviewed = completedReviews.length;
    const durations = completedReviews
      .map((r) => r.durationMs)
      .filter((d): d is number => typeof d === 'number' && d > 0);
    const averageReviewTimeSec =
      durations.length > 0
        ? Number((durations.reduce((a, b) => a + b, 0) / durations.length / 1000).toFixed(1))
        : 0;

    let approvedOrPosted = 0;
    let totalTriaged = 0;
    for (const row of triagedCounts) {
      totalTriaged += row.count;
      if (row._id === 'approved' || row._id === 'edited' || row._id === 'posted') {
        approvedOrPosted += row.count;
      }
    }
    const approvalRatePct =
      totalTriaged > 0 ? Math.round((approvedOrPosted / totalTriaged) * 100) : 0;

    const severityMap = new Map<AiCommentSeverity, number>(
      severityAgg.map((item) => [item._id, item.count]),
    );
    const issuesBySeverity: Array<{
      severity: AiCommentSeverity;
      label: string;
      count: number;
    }> = [
      { severity: 'bug', label: 'Bug', count: severityMap.get('bug') ?? 0 },
      { severity: 'security', label: 'Security', count: severityMap.get('security') ?? 0 },
      {
        severity: 'performance',
        label: 'Performance',
        count: severityMap.get('performance') ?? 0,
      },
      { severity: 'style', label: 'Style', count: severityMap.get('style') ?? 0 },
    ];

    const weeklyActivity = await this.buildWeeklyActivity(userObjectId);

    const repoIds = [...new Set(recentReviewDocs.map((r) => r.repositoryId.toString()))];
    const prIds = [...new Set(recentReviewDocs.map((r) => r.pullRequestId.toString()))];

    const [repos, prs] = await Promise.all([
      repoIds.length > 0
        ? this.repoModel
            .find({ _id: { $in: repoIds.map((id) => new Types.ObjectId(id)) } })
            .select('fullName')
            .exec()
        : Promise.resolve([]),
      prIds.length > 0
        ? this.prModel
            .find({ _id: { $in: prIds.map((id) => new Types.ObjectId(id)) } })
            .select('title reviewStatus')
            .exec()
        : Promise.resolve([]),
    ]);

    const repoNameMap = new Map(repos.map((r) => [r.id, r.fullName]));
    const prMap = new Map(prs.map((p) => [p.id, p]));

    const recentReviews = recentReviewDocs.map((rev) => {
      const pr = prMap.get(rev.pullRequestId.toString());
      return {
        id: rev.id,
        repoId: rev.repositoryId.toString(),
        repoName: repoNameMap.get(rev.repositoryId.toString()) ?? 'Repository',
        prNumber: rev.prNumber,
        prTitle: pr?.title ?? `Pull Request #${rev.prNumber}`,
        status: pr?.reviewStatus ?? (rev.status === 'completed' ? 'pending_approval' : 'in_progress'),
        issuesFound: rev.commentCount,
        durationSec: rev.durationMs ? Number((rev.durationMs / 1000).toFixed(1)) : 0,
        reviewedAt: (rev as unknown as { createdAt?: Date }).createdAt?.toISOString() ?? new Date().toISOString(),
      };
    });

    return {
      totalPrsReviewed,
      prsReviewedDelta: totalPrsReviewed > 0 ? `${totalPrsReviewed} total` : '0',
      pendingApprovalCount,
      averageReviewTimeSec,
      averageReviewTimeDelta: durations.length > 0 ? `${durations.length} runs` : '—',
      approvalRatePct,
      issuesBySeverity,
      weeklyActivity,
      recentReviews,
    };
  }

  private async buildWeeklyActivity(userObjectId: Types.ObjectId) {
    const today = new Date();
    const days: Array<{ key: string; label: string }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setUTCDate(today.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
      days.push({ key, label });
    }

    const startDate = new Date(`${days[0].key}T00:00:00.000Z`);
    const agg = await this.commentModel
      .aggregate<{ _id: { day: string; severity: AiCommentSeverity }; count: number }>([
        { $match: { userId: userObjectId, createdAt: { $gte: startDate } } },
        {
          $group: {
            _id: {
              day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              severity: '$severity',
            },
            count: { $sum: 1 },
          },
        },
      ])
      .exec();

    const lookup = new Map<string, number>();
    for (const row of agg) {
      lookup.set(`${row._id.day}:${row._id.severity}`, row.count);
    }

    return {
      labels: days.map((d) => d.label),
      bugs: days.map((d) => lookup.get(`${d.key}:bug`) ?? 0),
      security: days.map((d) => lookup.get(`${d.key}:security`) ?? 0),
      performance: days.map((d) => lookup.get(`${d.key}:performance`) ?? 0),
      style: days.map((d) => lookup.get(`${d.key}:style`) ?? 0),
    };
  }
}
