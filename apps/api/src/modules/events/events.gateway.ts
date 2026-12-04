import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AUTH_COOKIE_NAME } from '../auth/strategies/jwt.strategy';

export type ReviewProgressStage =
  | 'queued'
  | 'processing'
  | 'reviewed'
  | 'approving'
  | 'posting'
  | 'posted'
  | 'failed';

export interface ReviewProgressEvent {
  reviewId: string;
  repoId: string;
  repoName?: string;
  prNumber: number;
  prTitle?: string;
  stage: ReviewProgressStage;
  commentCount?: number;
  postedCount?: number;
  errorMessage?: string;
  timestamp: string;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  return cookieHeader.split(';').reduce<Record<string, string>>((acc, part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      acc[key] = val;
    }
    return acc;
  }, {});
}

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server?: Server;

  private readonly logger = new Logger(EventsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const cookies = parseCookies(client.handshake.headers.cookie);
      const token =
        cookies[AUTH_COOKIE_NAME] ||
        (client.handshake.auth?.token as string | undefined);

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
      });

      await client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {
    // Room cleanup is handled automatically by Socket.IO
  }

  emitReviewProgress(userId: string, event: ReviewProgressEvent) {
    if (!this.server) return;
    this.logger.debug(`Emit review:progress [${event.stage}] for PR #${event.prNumber}`);
    this.server.to(`user:${userId}`).emit('review:progress', event);
  }
}
