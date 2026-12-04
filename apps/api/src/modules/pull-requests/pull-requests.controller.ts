import { Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AUTH_COOKIE_NAME } from '../auth/strategies/jwt.strategy';
import { ListPullRequestsQueryDto } from './dto/list-pull-requests.dto';
import { PullRequestsService } from './pull-requests.service';

@ApiTags('pull-requests')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller('repositories/:repoId/pull-requests')
export class PullRequestsController {
  constructor(private readonly pullRequestsService: PullRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'List pull requests for a connected repository' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('repoId') repoId: string,
    @Query() query: ListPullRequestsQueryDto,
  ) {
    return this.pullRequestsService.list(user.userId, repoId, query.state ?? 'open');
  }

  @Get(':prNumber')
  @ApiOperation({ summary: 'Get pull request metadata and parsed file diffs' })
  getDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('repoId') repoId: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
  ) {
    return this.pullRequestsService.getDetail(user.userId, repoId, prNumber);
  }
}
