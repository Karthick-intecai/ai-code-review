import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class ListRepositoriesQueryDto {
  @ApiPropertyOptional({ description: 'Search by repo name, language, or description' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ['all', 'connected', 'disconnected'] })
  @IsOptional()
  @IsIn(['all', 'connected', 'disconnected'])
  connected?: 'all' | 'connected' | 'disconnected';
}
