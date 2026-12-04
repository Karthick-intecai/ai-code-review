import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { UserSettings, UserSettingsDocument } from './schemas/user-settings.schema';

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(UserSettings.name)
    private readonly settingsModel: Model<UserSettingsDocument>,
    private readonly configService: ConfigService,
  ) {}

  async getOrCreate(userId: string) {
    const userObjectId = new Types.ObjectId(userId);
    let doc = await this.settingsModel.findOne({ userId: userObjectId }).exec();
    if (!doc) {
      doc = await this.settingsModel.create({
        userId: userObjectId,
        model: this.configService.getOrThrow<string>('LLM_DEFAULT_MODEL'),
      });
    }
    return this.serialize(doc);
  }

  async update(userId: string, dto: UpdateSettingsDto) {
    const userObjectId = new Types.ObjectId(userId);
    const doc = await this.settingsModel
      .findOneAndUpdate(
        { userId: userObjectId },
        { $set: dto, $setOnInsert: { userId: userObjectId } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .exec();

    return this.serialize(doc);
  }

  private serialize(doc: UserSettingsDocument) {
    return {
      model: doc.model,
      strictness: doc.strictness,
      ignoredPatterns: doc.ignoredPatterns,
      autoQueueOnOpen: doc.autoQueueOnOpen ?? true,
      autoApproveAndPost: doc.autoApproveAndPost ?? true,
    };
  }
}
