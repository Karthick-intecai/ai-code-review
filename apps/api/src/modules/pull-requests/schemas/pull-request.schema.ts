import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type PullRequestDocument = HydratedDocument<PullRequest>;

export type ReviewStatus =
  | 'not_reviewed'
  | 'queued'
  | 'in_progress'
  | 'pending_approval'
  | 'posted'
  | 'failed';

@Schema({ timestamps: true, collection: 'pull_requests' })
export class PullRequest {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Repository', required: true, index: true })
  repositoryId!: Types.ObjectId;

  @Prop({ required: true })
  githubPrId!: number;

  @Prop({ required: true })
  number!: number;

  @Prop({ required: true })
  title!: string;

  @Prop({ required: true })
  authorUsername!: string;

  @Prop()
  authorAvatarUrl?: string;

  @Prop({ enum: ['open', 'closed', 'merged'], default: 'open' })
  state!: 'open' | 'closed' | 'merged';

  @Prop({ required: true })
  headSha!: string;

  @Prop()
  lastReviewedSha?: string;

  @Prop({ required: true })
  baseBranch!: string;

  @Prop({ required: true })
  headBranch!: string;

  @Prop({ required: true })
  htmlUrl!: string;

  @Prop({
    enum: ['not_reviewed', 'queued', 'in_progress', 'pending_approval', 'posted', 'failed'],
    default: 'not_reviewed',
  })
  reviewStatus!: ReviewStatus;

  @Prop({ default: 0 })
  commentCount!: number;

  @Prop({ default: 0 })
  additions!: number;

  @Prop({ default: 0 })
  deletions!: number;

  @Prop()
  lastSyncedAt?: Date;
}

export const PullRequestSchema = SchemaFactory.createForClass(PullRequest);
PullRequestSchema.index({ userId: 1, repositoryId: 1, number: 1 }, { unique: true });
