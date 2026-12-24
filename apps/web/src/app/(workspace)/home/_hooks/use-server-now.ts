/** @module 책임: 서버 시각에서 이어 센 지금을 분이나 초마다 한 번 새로 준다. 서버를 다시 부르지 않는다. */
'use client';

import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useSyncExternalStore } from 'react';

import { homeBeat } from '@/shared/lib/time-policy';

import { serverNow, serverNowAtFirst } from '../_utils/server-clock';

const BEAT: ElapsedMilliseconds = homeBeat.second;
const STEP = { minute: homeBeat.second * 60, second: homeBeat.second } as const;

function subscribe(onBeat: () => void): () => void {
  const timer = window.setInterval(onBeat, BEAT);
  return () => window.clearInterval(timer);
}

/** 같은 단위 안에서는 같은 값이라 초마다 깨어나도 바뀔 때만 다시 그린다. */
export function useServerNow(asOf: string, unit: keyof typeof STEP): number {
  const step = STEP[unit];
  return useSyncExternalStore(
    subscribe,
    () => serverNow(asOf, performance.now(), step),
    () => serverNowAtFirst(asOf, step)
  );
}
