import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  @IsNotEmpty()
  MONGODB_URI!: string;

  @IsString()
  @IsNotEmpty()
  REDIS_HOST: string = 'localhost';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  REDIS_PORT: number = 6379;

  @IsString()
  @IsNotEmpty()
  FRONTEND_URL: string = 'http://localhost:3000';

  @IsString()
  @MinLength(16)
  JWT_SECRET!: string;

  @IsString()
  @Matches(/^[0-9a-fA-F]{64}$/, {
    message: 'TOKEN_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)',
  })
  TOKEN_ENCRYPTION_KEY!: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_CLIENT_ID!: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_CLIENT_SECRET!: string;

  @IsString()
  @IsNotEmpty()
  GITHUB_CALLBACK_URL: string = 'http://localhost:4000/api/auth/github/callback';

  @IsOptional()
  @IsString()
  GITHUB_WEBHOOK_SECRET?: string;

  @IsString()
  @IsNotEmpty()
  LLM_API_KEY!: string;

  @IsUrl({ require_tld: false })
  @IsNotEmpty()
  LLM_BASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  LLM_DEFAULT_MODEL!: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((err) => Object.values(err.constraints ?? {}).join(', '))
      .filter(Boolean);
    throw new Error(`Environment validation failed:\n- ${messages.join('\n- ')}`);
  }
  return validatedConfig;
}
