import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { GithubProfileInput, UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async loginWithGithub(profile: GithubProfileInput): Promise<{ accessToken: string }> {
    const user = await this.usersService.upsertFromGithub(profile);
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      githubId: user.githubId,
      username: user.username,
    });
    return { accessToken };
  }

  async getProfile(userId: string) {
    const user = await this.usersService.findById(userId);
    return {
      id: user.id,
      githubId: user.githubId,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      email: user.email,
    };
  }
}
