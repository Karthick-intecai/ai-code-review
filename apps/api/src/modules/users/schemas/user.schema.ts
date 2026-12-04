import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, unique: true, index: true })
  githubId!: string;

  @Prop({ required: true })
  username!: string;

  @Prop({ required: true })
  displayName!: string;

  @Prop()
  avatarUrl?: string;

  @Prop()
  email?: string;

  @Prop({ required: true, select: false })
  encryptedAccessToken!: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
