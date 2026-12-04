import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RepositoryDocument = HydratedDocument<Repository>;

@Schema({ timestamps: true, collection: 'repositories' })
export class Repository {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  githubRepoId!: number;

  @Prop({ required: true })
  owner!: string;

  @Prop({ required: true })
  name!: string;

  @Prop({ required: true })
  fullName!: string;

  @Prop({ default: false })
  private!: boolean;

  @Prop({ default: 'main' })
  defaultBranch!: string;

  @Prop({ default: 'Unknown' })
  language!: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ default: false })
  connected!: boolean;

  @Prop()
  connectedAt?: Date;

  @Prop({ default: 0 })
  openPrCount!: number;
}

export const RepositorySchema = SchemaFactory.createForClass(Repository);
RepositorySchema.index({ userId: 1, githubRepoId: 1 }, { unique: true });
