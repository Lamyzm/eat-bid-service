/**
 * @module 책임: 새로 끼운 줄에만 한 번 도는 강조의 켜고 거두기를 소유한다. 움직임이 끝나면(`animationend`) 그 줄을 거두고, 숨은 탭처럼
 * 움직임이 돌지 않는 때를 위해 타이머가 묶음째 한 번 더 거둔다(web redesign 02 §2.4). 깜빡임·소리는 없다.
 *
 * 강조할 줄은 렌더 중에 묶음(`flash`)에서 셈한다. 거둔 것만 상태로 둔다 — 묶음이 바뀌면 거둔 기록은 저절로 뜻을 잃는다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';
import { useCallback, useEffect, useState } from 'react';

import { intakePoll } from '@/shared/lib/time-policy';

const NONE: ReadonlySet<string> = new Set();
const SWEEP_AFTER: ElapsedMilliseconds = intakePoll.flashSweep;

export interface ArrivalFlash {
  readonly flashing: ReadonlySet<string>;
  readonly settle: (key: string) => void;
}

export function useArrivalFlash(
  flash: { readonly id: number; readonly keys: readonly string[] } | null
): ArrivalFlash {
  const [settled, setSettled] = useState<{
    readonly id: number;
    readonly keys: ReadonlySet<string>;
  }>({ id: -1, keys: NONE });
  const [sweptId, setSweptId] = useState<number | null>(null);
  const flashId = flash?.id ?? null;

  useEffect(() => {
    if (flashId === null) return;
    const sweep = setTimeout(() => setSweptId(flashId), SWEEP_AFTER);
    return () => clearTimeout(sweep);
  }, [flashId]);

  const settle = useCallback(
    (key: string) => {
      if (flashId === null) return;
      setSettled((current) =>
        current.id === flashId
          ? { id: flashId, keys: new Set([...current.keys, key]) }
          : { id: flashId, keys: new Set([key]) }
      );
    },
    [flashId]
  );

  if (flash === null || sweptId === flash.id) return { flashing: NONE, settle };
  const done = settled.id === flash.id ? settled.keys : NONE;
  return { flashing: new Set(flash.keys.filter((key) => !done.has(key))), settle };
}
