import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
  validateSync,
} from 'class-validator';
import { AiCommentSeverity, AiReviewCommentItem } from './llm.types';

const SEVERITIES: AiCommentSeverity[] = ['bug', 'security', 'performance', 'style'];

export class AiReviewCommentDto {
  @IsString()
  @MinLength(1)
  file!: string;

  @IsInt()
  @Min(1)
  line!: number;

  @IsIn(SEVERITIES)
  severity!: AiCommentSeverity;

  @IsString()
  @MinLength(3)
  comment!: string;

  @IsOptional()
  @IsString()
  suggestedFix?: string;
}

export class AiReviewResponseDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  comments!: AiReviewCommentDto[];
}

@Injectable()
export class AiReviewValidator {
  parseAndValidate(
    rawContent: string,
    allowedFiles: Set<string>,
  ): AiReviewCommentItem[] {
    const trimmed = rawContent.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    const cleaned = fenceMatch ? fenceMatch[1].trim() : trimmed;

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('LLM returned invalid JSON');
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('LLM response must be a JSON object');
    }

    const dto = plainToInstance(AiReviewResponseDto, parsed);
    const rawComments = (parsed as { comments?: unknown }).comments;
    if (!Array.isArray(rawComments)) {
      throw new Error('LLM response missing comments array');
    }

    dto.comments = rawComments.map((item) => plainToInstance(AiReviewCommentDto, item));
    const errors = validateSync(dto, { whitelist: true, forbidNonWhitelisted: false });
    if (errors.length > 0) {
      throw new Error('LLM response failed schema validation');
    }

    return dto.comments
      .filter((item) => allowedFiles.has(item.file))
      .map((item) => ({
        file: item.file,
        line: item.line,
        severity: item.severity,
        comment: item.comment.trim(),
        suggestedFix: item.suggestedFix?.trim() || undefined,
      }));
  }
}
