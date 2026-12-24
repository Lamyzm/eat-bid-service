/**
 * @module 책임: 서버 시각에서 이어 센 지금을 화면에 준다. 분이 바뀔 때만, 또는 정한 시각을 지날 때 한 번만 다시 그린다. 읽는 곳이 여럿이어도 초마다 깨는 시계는
 * 하나다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useSyncExternalStore } from 'react';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { homeBeat } from '@/shared/lib/time-policy';

import { minuteOf, serverNow } from '../_utils/server-clock';

const BEAT: ElapsedMilliseconds = homeBeat.second;
const listeners = new Set<() => void>();
let timer: number | null = null;

function subscribe(onBeat: () => void): () => void {
  listeners.add(onBeat);
  timer ??= window.setInterval(() => {
    for (const listener of listeners) listener();
  }, BEAT);
  return () => {
    listeners.delete(onBeat);
    if (listeners.size > 0 || timer === null) return;
    window.clearInterval(timer);
    timer = null;
  };
}

/** 분 단위의 지금이다(밀리초). */
export function useNow(asOf: string): number {
  return useSyncExternalStore(
    subscribe,
    () => minuteOf(serverNow(asOf, performance.now())),
    () => minuteOf(instantMilliseconds(asOf))
  );
}

/** 그 시각이 지났는가다. 시각을 모르면 지나지 않은 것으로 둔다. */
export function usePassed(asOf: string, instant: string | null): boolean {
  const at = instant === null ? Number.POSITIVE_INFINITY : instantMilliseconds(instant);
  return useSyncExternalStore(
    subscribe,
    () => serverNow(asOf, performance.now()) >= at,
    () => instantMilliseconds(asOf) >= at
  );
}
