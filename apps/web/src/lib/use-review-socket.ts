'use client';

import * as React from 'react';
import { io, Socket } from 'socket.io-client';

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

function getSocketBaseUrl(): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function useReviewSocket(
  onProgress: (event: ReviewProgressEvent) => void,
) {
  const callbackRef = React.useRef(onProgress);
  callbackRef.current = onProgress;

  React.useEffect(() => {
    const socket: Socket = io(getSocketBaseUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('review:progress', (event: ReviewProgressEvent) => {
      callbackRef.current(event);
    });

    return () => {
      socket.disconnect();
    };
  }, []);
}
