import { Module } from '@nestjs/common';
import { AiReviewValidator } from './ai-review.validator';
import { GrokLlmProvider } from './grok-llm.provider';
import { LLM_PROVIDER } from './llm.types';

@Module({
  providers: [
    AiReviewValidator,
    GrokLlmProvider,
    {
      provide: LLM_PROVIDER,
      useExisting: GrokLlmProvider,
    },
  ],
  exports: [LLM_PROVIDER, AiReviewValidator],
})
export class LlmModule {}
