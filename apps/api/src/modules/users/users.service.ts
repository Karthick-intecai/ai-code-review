import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CryptoService } from '../../common/crypto/crypto.service';
import { User, UserDocument } from './schemas/user.schema';

export interface GithubProfileInput {
  githubId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  email?: string;
  accessToken: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly cryptoService: CryptoService,
  ) {}

  async upsertFromGithub(input: GithubProfileInput): Promise<UserDocument> {
    const encryptedAccessToken = this.cryptoService.encrypt(input.accessToken);

    const user = await this.userModel
      .findOneAndUpdate(
        { githubId: input.githubId },
        {
          githubId: input.githubId,
          username: input.username,
          displayName: input.displayName,
          avatarUrl: input.avatarUrl,
          email: input.email,
          encryptedAccessToken,
        },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .exec();

    return user;
  }

  async findById(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async getDecryptedGithubToken(userId: string): Promise<string> {
    const user = await this.userModel
      .findById(userId)
      .select('+encryptedAccessToken')
      .exec();

    if (!user || !user.encryptedAccessToken) {
      throw new NotFoundException('GitHub access token not found for user');
    }

    return this.cryptoService.decrypt(user.encryptedAccessToken);
  }
}
