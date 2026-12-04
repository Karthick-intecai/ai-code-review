import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { ReviewStrictness } from '../../llm/llm.types';

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'grok-3-mini' })
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional({ enum: ['relaxed', 'balanced', 'strict'] })
  @IsOptional()
  @IsIn(['relaxed', 'balanced', 'strict'])
  strictness?: ReviewStrictness;

  @ApiPropertyOptional({ type: [String], example: ['*.lock', 'dist/**'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ignoredPatterns?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoQueueOnOpen?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  autoApproveAndPost?: boolean;
}
