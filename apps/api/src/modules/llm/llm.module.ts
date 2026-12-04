import { Module } from '@nestjs/common';
import { AiReviewValidator } from './ai-review.validator';
import { LLM_PROVIDER } from './llm.types';
import { OpenAiCompatibleLlmProvider } from './openai-compatible-llm.provider';

@Module({
  providers: [
    AiReviewValidator,
    OpenAiCompatibleLlmProvider,
    {
      provide: LLM_PROVIDER,
      useExisting: OpenAiCompatibleLlmProvider,
    },
  ],
  exports: [LLM_PROVIDER, AiReviewValidator],
})
export class LlmModule {}
