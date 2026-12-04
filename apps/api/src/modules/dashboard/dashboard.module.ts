import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PullRequest, PullRequestSchema } from '../pull-requests/schemas/pull-request.schema';
import { Repository, RepositorySchema } from '../repositories/schemas/repository.schema';
import { ReviewComment, ReviewCommentSchema } from '../reviews/schemas/review-comment.schema';
import { Review, ReviewSchema } from '../reviews/schemas/review.schema';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Review.name, schema: ReviewSchema },
      { name: ReviewComment.name, schema: ReviewCommentSchema },
      { name: PullRequest.name, schema: PullRequestSchema },
      { name: Repository.name, schema: RepositorySchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
