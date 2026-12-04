import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GithubApiService } from '../../common/github/github-api.service';
import { UsersService } from '../users/users.service';
import { ListRepositoriesQueryDto } from './dto/list-repositories.dto';
import { Repository, RepositoryDocument } from './schemas/repository.schema';

@Injectable()
export class RepositoriesService {
  constructor(
    @InjectModel(Repository.name)
    private readonly repoModel: Model<RepositoryDocument>,
    private readonly usersService: UsersService,
    private readonly githubApi: GithubApiService,
  ) {}

  async list(userId: string, query: ListRepositoriesQueryDto) {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
    };

    if (query.connected === 'connected') {
      filter.connected = true;
    } else if (query.connected === 'disconnected') {
      filter.connected = false;
    }

    if (query.search?.trim()) {
      const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ fullName: regex }, { language: regex }, { description: regex }];
    }

    const repos = await this.repoModel
      .find(filter)
      .sort({ connected: -1, updatedAt: -1 })
      .exec();

    return repos.map((repo) => this.serialize(repo));
  }

  async syncFromGithub(userId: string) {
    const token = await this.usersService.getDecryptedGithubToken(userId);
    const githubRepos = await this.githubApi.listUserRepos(token);
    const userObjectId = new Types.ObjectId(userId);

    const ops = githubRepos.map((gh) => ({
      updateOne: {
        filter: { userId: userObjectId, githubRepoId: gh.id },
        update: {
          $set: {
            owner: gh.owner.login,
            name: gh.name,
            fullName: gh.full_name,
            private: gh.private,
            defaultBranch: gh.default_branch ?? 'main',
            language: gh.language ?? 'Unknown',
            description: gh.description ?? '',
            openPrCount: gh.open_issues_count ?? 0,
          },
          $setOnInsert: {
            userId: userObjectId,
            githubRepoId: gh.id,
            connected: false,
          },
        },
        upsert: true,
      },
    }));

    if (ops.length > 0) {
      await this.repoModel.bulkWrite(ops);
    }

    return this.list(userId, {});
  }

  async setConnection(userId: string, repoId: string, connected: boolean) {
    if (!Types.ObjectId.isValid(repoId)) {
      throw new NotFoundException('Repository not found');
    }

    const repo = await this.repoModel
      .findOneAndUpdate(
        { _id: new Types.ObjectId(repoId), userId: new Types.ObjectId(userId) },
        {
          connected,
          connectedAt: connected ? new Date() : undefined,
        },
        { new: true },
      )
      .exec();

    if (!repo) {
      throw new NotFoundException('Repository not found');
    }

    return this.serialize(repo);
  }

  async findOwnedRepo(userId: string, repoId: string): Promise<RepositoryDocument> {
    if (!Types.ObjectId.isValid(repoId)) {
      throw new NotFoundException('Repository not found');
    }
    const repo = await this.repoModel
      .findOne({ _id: new Types.ObjectId(repoId), userId: new Types.ObjectId(userId) })
      .exec();

    if (!repo) {
      throw new NotFoundException('Repository not found');
    }
    return repo;
  }

  private serialize(repo: RepositoryDocument) {
    return {
      id: repo.id,
      githubRepoId: repo.githubRepoId,
      owner: repo.owner,
      name: repo.name,
      fullName: repo.fullName,
      private: repo.private,
      defaultBranch: repo.defaultBranch,
      language: repo.language,
      description: repo.description,
      connected: repo.connected,
      connectedAt: repo.connectedAt,
      openPrCount: repo.openPrCount,
    };
  }
}
