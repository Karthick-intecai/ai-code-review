import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateReviewCommentDto {
  @ApiProperty({ enum: ['pending', 'approved', 'edited', 'rejected'] })
  @IsIn(['pending', 'approved', 'edited', 'rejected'])
  status!: 'pending' | 'approved' | 'edited' | 'rejected';

  @ApiPropertyOptional({ description: 'Edited comment body when status is edited' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  editedComment?: string;
}
