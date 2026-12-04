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

type ProgressListener = (event: ReviewProgressEvent) => void;

interface ReviewSocketContextValue {
  liveEvents: ReviewProgressEvent[];
  subscribe: (listener: ProgressListener) => () => void;
}

const ReviewSocketContext = React.createContext<ReviewSocketContextValue>({
  liveEvents: [],
  subscribe: () => () => {},
});

export function ReviewSocketProvider({ children }: { children: React.ReactNode }) {
  const [liveEvents, setLiveEvents] = React.useState<ReviewProgressEvent[]>([]);
  const listenersRef = React.useRef<Set<ProgressListener>>(new Set());

  React.useEffect(() => {
    const socket: Socket = io(getSocketBaseUrl(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('review:progress', (event: ReviewProgressEvent) => {
      setLiveEvents((prev) =>
        [event, ...prev.filter((e) => e.reviewId !== event.reviewId)].slice(0, 8),
      );
      listenersRef.current.forEach((listener) => listener(event));
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const subscribe = React.useCallback((listener: ProgressListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const value = React.useMemo(
    () => ({ liveEvents, subscribe }),
    [liveEvents, subscribe],
  );

  return React.createElement(ReviewSocketContext.Provider, { value }, children);
}

export function useReviewSocketContext() {
  return React.useContext(ReviewSocketContext);
}

export function useReviewSocket(onProgress: (event: ReviewProgressEvent) => void) {
  const { subscribe } = React.useContext(ReviewSocketContext);
  const callbackRef = React.useRef(onProgress);
  callbackRef.current = onProgress;

  React.useEffect(() => {
    return subscribe((event) => {
      callbackRef.current(event);
    });
  }, [subscribe]);
}
