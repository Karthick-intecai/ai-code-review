import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ReviewStrictness } from '../../llm/llm.types';

export type ReviewDocument = HydratedDocument<Review>;
export type ReviewJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

@Schema({ timestamps: true, collection: 'reviews' })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Repository', required: true, index: true })
  repositoryId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'PullRequest', required: true, index: true })
  pullRequestId!: Types.ObjectId;

  @Prop({ required: true })
  prNumber!: number;

  @Prop()
  jobId?: string;

  @Prop({ enum: ['queued', 'processing', 'completed', 'failed'], default: 'queued' })
  status!: ReviewJobStatus;

  @Prop()
  errorMessage?: string;

  @Prop({ required: true })
  modelUsed!: string;

  @Prop({ enum: ['relaxed', 'balanced', 'strict'], default: 'balanced' })
  strictness!: ReviewStrictness;

  @Prop({ default: 0 })
  commentCount!: number;

  @Prop()
  durationMs?: number;

  @Prop()
  startedAt?: Date;

  @Prop()
  completedAt?: Date;

  @Prop()
  postedToGithubAt?: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
ReviewSchema.index({ userId: 1, pullRequestId: 1, createdAt: -1 });
