import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as cookieParser from 'cookie-parser';
import * as request from 'supertest';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PullRequestsController } from '../src/modules/pull-requests/pull-requests.controller';
import { PullRequestsService } from '../src/modules/pull-requests/pull-requests.service';
import { RepositoriesController } from '../src/modules/repositories/repositories.controller';
import { RepositoriesService } from '../src/modules/repositories/repositories.service';

describe('DiffGuard API (e2e)', () => {
  let app: INestApplication;

  const mockReposService = {
    list: jest.fn().mockResolvedValue([
      {
        id: 'repo_1',
        fullName: 'acme-cloud/billing-service',
        connected: true,
      },
    ]),
  };

  const mockPrsService = {
    getDetail: jest.fn().mockResolvedValue({
      number: 142,
      title: 'fix: idempotent stripe webhook',
      files: [{ filename: 'src/charge.ts', lines: ['+const a = 1;'] }],
    }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RepositoriesController, PullRequestsController],
      providers: [
        { provide: RepositoriesService, useValue: mockReposService },
        { provide: PullRequestsService, useValue: mockPrsService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: { switchToHttp: () => { getRequest: () => { user?: unknown } } }) => {
          ctx.switchToHttp().getRequest().user = {
            userId: '507f1f77bcf86cd799439011',
            githubId: '999',
            username: 'alexdev',
          };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/repositories scopes query to authenticated user', async () => {
    const res = await request(app.getHttpServer()).get('/api/repositories').expect(200);
    expect(mockReposService.list).toHaveBeenCalledWith('507f1f77bcf86cd799439011', {});
    expect(res.body).toHaveLength(1);
  });

  it('GET /api/repositories rejects invalid query params with consistent error shape', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/repositories?connected=invalid_value')
      .expect(400);

    expect(res.body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      path: '/api/repositories?connected=invalid_value',
    });
    expect(res.body.timestamp).toBeDefined();
  });

  it('GET /api/repositories/:repoId/pull-requests/:prNumber returns parsed diff detail', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/repositories/repo_1/pull-requests/142')
      .expect(200);

    expect(mockPrsService.getDetail).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      'repo_1',
      142,
    );
    expect(res.body.number).toBe(142);
  });
});
