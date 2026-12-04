import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AUTH_COOKIE_NAME } from '../auth/strategies/jwt.strategy';
import { UpdateReviewCommentDto } from './dto/update-review-comment.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('reviews')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@UseGuards(JwtAuthGuard)
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('repositories/:repoId/pull-requests/:prNumber/reviews')
  @ApiOperation({ summary: 'Enqueue a background Grok AI review job for a PR' })
  enqueue(
    @CurrentUser() user: AuthenticatedUser,
    @Param('repoId') repoId: string,
    @Param('prNumber', ParseIntPipe) prNumber: number,
  ) {
    return this.reviewsService.enqueueReview(user.userId, repoId, prNumber);
  }

  @Get('reviews/:reviewId/status')
  @ApiOperation({ summary: 'Poll AI review job status' })
  getStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
  ) {
    return this.reviewsService.getStatus(user.userId, reviewId);
  }

  @Patch('reviews/:reviewId/comments/:commentId')
  @ApiOperation({ summary: 'Approve, edit, or reject an AI review comment' })
  updateComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
    @Param('commentId') commentId: string,
    @Body() dto: UpdateReviewCommentDto,
  ) {
    return this.reviewsService.updateComment(user.userId, reviewId, commentId, dto);
  }

  @Post('reviews/:reviewId/post')
  @ApiOperation({ summary: 'Post only approved/edited comments to GitHub PR review API' })
  postApproved(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
  ) {
    return this.reviewsService.postApprovedToGithub(user.userId, reviewId);
  }
}
