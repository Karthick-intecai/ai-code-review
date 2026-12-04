export const AI_REVIEWS_QUEUE = 'ai-reviews';

export interface AiReviewJobPayload {
  reviewId: string;
  userId: string;
  repoId: string;
  prNumber: number;
  autoPost?: boolean;
}
