import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-github2';
import { GithubProfileInput } from '../../users/users.service';

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(configService: ConfigService) {
    super({
      clientID: configService.getOrThrow<string>('GITHUB_CLIENT_ID'),
      clientSecret: configService.getOrThrow<string>('GITHUB_CLIENT_SECRET'),
      callbackURL: configService.getOrThrow<string>('GITHUB_CALLBACK_URL'),
      scope: ['read:user', 'repo'],
    });
  }

  validate(
    accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): GithubProfileInput {
    return {
      githubId: profile.id,
      username: profile.username ?? profile.displayName ?? 'github-user',
      displayName: profile.displayName || profile.username || 'GitHub User',
      avatarUrl: profile.photos?.[0]?.value,
      email: profile.emails?.[0]?.value,
      accessToken,
    };
  }
}
