import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { GithubPrWebhookPayload, WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('github')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive GitHub pull_request webhook events for auto-review' })
  handleGithub(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-github-event') event: string,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() payload: GithubPrWebhookPayload,
  ) {
    this.webhooksService.verifySignature(req.rawBody, signature);
    return this.webhooksService.handleGithubEvent(event, payload);
  }
}
