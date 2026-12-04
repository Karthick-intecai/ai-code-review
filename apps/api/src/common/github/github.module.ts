import { Global, Module } from '@nestjs/common';
import { GithubApiService } from './github-api.service';

@Global()
@Module({
  providers: [GithubApiService],
  exports: [GithubApiService],
})
export class GithubModule {}
