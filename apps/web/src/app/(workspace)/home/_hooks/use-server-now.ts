/**
 * @module 책임: 서버 시각에서 이어 센 지금을 분이나 초가 바뀔 때마다 새로 준다. 서버를 다시 부르지 않고, 다음에 바뀔 때까지 깨어나지 않는다. 창이 가려진
 * 동안에는 멈춰 있다가 돌아오면 지금으로 한 번에 바뀐다.
 */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useCallback, useSyncExternalStore } from 'react';

import { homeBeat } from '@/shared/lib/time-policy';

import { serverNow, serverNowAtFirst, untilNextStep } from '../_utils/server-clock';

export function useServerNow(asOf: string, unit: 'minute' | 'second'): number {
  const step = homeBeat[unit];
  const subscribe = useCallback(
    (onBeat: () => void) => {
      let timer: number | undefined;
      const wait = () => {
        const left: ElapsedMilliseconds = untilNextStep(asOf, performance.now(), step);
        timer = window.setTimeout(beat, left);
      };
      const beat = () => {
        onBeat();
        wait();
      };
      const follow = () => {
        window.clearTimeout(timer);
        if (!document.hidden) beat();
      };
      if (!document.hidden) wait();
      document.addEventListener('visibilitychange', follow);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', follow);
      };
    },
    [asOf, step]
  );
  return useSyncExternalStore(
    subscribe,
    () => serverNow(asOf, performance.now(), step),
    () => serverNowAtFirst(asOf, step)
  );
}
