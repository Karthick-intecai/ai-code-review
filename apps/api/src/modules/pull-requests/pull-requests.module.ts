import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RepositoriesModule } from '../repositories/repositories.module';
import { ReviewComment, ReviewCommentSchema } from '../reviews/schemas/review-comment.schema';
import { Review, ReviewSchema } from '../reviews/schemas/review.schema';
import { UsersModule } from '../users/users.module';
import { DiffParserService } from './diff-parser.service';
import { PullRequestsController } from './pull-requests.controller';
import { PullRequestsService } from './pull-requests.service';
import { PullRequest, PullRequestSchema } from './schemas/pull-request.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PullRequest.name, schema: PullRequestSchema },
      { name: Review.name, schema: ReviewSchema },
      { name: ReviewComment.name, schema: ReviewCommentSchema },
    ]),
    RepositoriesModule,
    UsersModule,
  ],
  controllers: [PullRequestsController],
  providers: [PullRequestsService, DiffParserService],
  exports: [PullRequestsService, DiffParserService],
})
export class PullRequestsModule {}
