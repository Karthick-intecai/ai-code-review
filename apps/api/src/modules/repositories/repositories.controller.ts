import { Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AUTH_COOKIE_NAME } from '../auth/strategies/jwt.strategy';
import { ListRepositoriesQueryDto } from './dto/list-repositories.dto';
import { RepositoriesService } from './repositories.service';

@ApiTags('repositories')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('repositories')
export class RepositoriesController {
  constructor(private readonly repositoriesService: RepositoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List repositories scoped to the logged-in user' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRepositoriesQueryDto,
  ) {
    return this.repositoriesService.list(user.userId, query);
  }

  @Post('sync')
  @ApiOperation({ summary: 'Sync repositories from GitHub REST API' })
  sync(@CurrentUser() user: AuthenticatedUser) {
    return this.repositoriesService.syncFromGithub(user.userId);
  }

  @Patch(':id/connect')
  @ApiOperation({ summary: 'Connect a repository for AI PR reviews' })
  connect(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.repositoriesService.setConnection(user.userId, id, true);
  }

  @Patch(':id/disconnect')
  @ApiOperation({ summary: 'Disconnect a repository' })
  disconnect(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.repositoriesService.setConnection(user.userId, id, false);
  }
}
