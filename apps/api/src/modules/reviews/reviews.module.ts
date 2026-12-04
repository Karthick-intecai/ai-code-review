import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LlmModule } from '../llm/llm.module';
import { PullRequestsModule } from '../pull-requests/pull-requests.module';
import { PullRequest, PullRequestSchema } from '../pull-requests/schemas/pull-request.schema';
import { Repository, RepositorySchema } from '../repositories/schemas/repository.schema';
import { RepositoriesModule } from '../repositories/repositories.module';
import { UserSettings, UserSettingsSchema } from '../settings/schemas/user-settings.schema';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { PrWatcherService } from './pr-watcher.service';
import { ReviewsController } from './reviews.controller';
import { AI_REVIEWS_QUEUE } from './reviews.constants';
import { ReviewsProcessor } from './reviews.processor';
import { ReviewsService } from './reviews.service';
import { ReviewComment, ReviewCommentSchema } from './schemas/review-comment.schema';
import { Review, ReviewSchema } from './schemas/review.schema';

@Module({
  imports: [
    BullModule.registerQueue({ name: AI_REVIEWS_QUEUE }),
    MongooseModule.forFeature([
      { name: Review.name, schema: ReviewSchema },
      { name: ReviewComment.name, schema: ReviewCommentSchema },
      { name: PullRequest.name, schema: PullRequestSchema },
      { name: Repository.name, schema: RepositorySchema },
      { name: UserSettings.name, schema: UserSettingsSchema },
    ]),
    RepositoriesModule,
    PullRequestsModule,
    UsersModule,
    SettingsModule,
    LlmModule,
  ],
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewsProcessor, PrWatcherService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
