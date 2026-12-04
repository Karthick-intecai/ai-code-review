import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ReviewStrictness } from '../../llm/llm.types';

export type UserSettingsDocument = HydratedDocument<UserSettings>;

@Schema({ timestamps: true, collection: 'user_settings' })
export class UserSettings {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ default: 'grok-3-mini' })
  model!: string;

  @Prop({ enum: ['relaxed', 'balanced', 'strict'], default: 'balanced' })
  strictness!: ReviewStrictness;

  @Prop({
    type: [String],
    default: ['*.lock', 'package-lock.json', 'dist/**', '*.min.js', 'coverage/**'],
  })
  ignoredPatterns!: string[];

  @Prop({ default: false })
  autoQueueOnOpen!: boolean;

  @Prop({ default: false })
  autoApproveAndPost!: boolean;
}

export const UserSettingsSchema = SchemaFactory.createForClass(UserSettings);
