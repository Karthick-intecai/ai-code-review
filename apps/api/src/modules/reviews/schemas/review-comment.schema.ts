import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { AiCommentSeverity } from '../../llm/llm.types';

export type ReviewCommentDocument = HydratedDocument<ReviewComment>;
export type ReviewCommentStatus = 'pending' | 'approved' | 'edited' | 'rejected' | 'posted';

@Schema({ timestamps: true, collection: 'review_comments' })
export class ReviewComment {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Review', required: true, index: true })
  reviewId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'PullRequest', required: true, index: true })
  pullRequestId!: Types.ObjectId;

  @Prop({ required: true })
  file!: string;

  @Prop({ required: true })
  line!: number;

  @Prop({ enum: ['RIGHT', 'LEFT'], default: 'RIGHT' })
  side!: 'RIGHT' | 'LEFT';

  @Prop({ enum: ['bug', 'security', 'performance', 'style'], required: true })
  severity!: AiCommentSeverity;

  @Prop({ required: true })
  comment!: string;

  @Prop()
  suggestedFix?: string;

  @Prop({
    enum: ['pending', 'approved', 'edited', 'rejected', 'posted'],
    default: 'pending',
  })
  status!: ReviewCommentStatus;

  @Prop()
  editedComment?: string;

  @Prop()
  githubCommentId?: number;

  @Prop()
  postedAt?: Date;
}

export const ReviewCommentSchema = SchemaFactory.createForClass(ReviewComment);
