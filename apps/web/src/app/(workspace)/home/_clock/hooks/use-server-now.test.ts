import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { act, cleanup, renderHook } from '@testing-library/react';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { useServerNow } from './use-server-now';

/** 답을 받고 이만큼 지나면 분이 바뀐다. */
const TURN = 5_000;

describe('분마다 바뀌는 지금', () => {
  let clock = 0;
  /** `reads`번 더 읽고 나면 시계가 `to`로 간다. */
  let leap: { reads: number; readonly to: number } | null = null;
  let alarm: { readonly ring: () => void; readonly after: number } | null = null;
  let spies: { mockRestore(): void }[] = [];

  beforeEach(() => {
    clock = 0;
    leap = null;
    alarm = null;
    spies = [
      spyOn(performance, 'now').mockImplementation(() => {
        if (leap !== null && leap.reads-- === 0) {
          clock = leap.to;
          leap = null;
        }
        return clock;
      }),
      spyOn(globalThis, 'setTimeout').mockImplementation(((ring: () => void, after: number) => {
        alarm = { ring, after };
        return 1;
      }) as never),
      spyOn(globalThis, 'clearTimeout').mockImplementation(() => {
        alarm = null;
      })
    ];
  });

  afterEach(() => {
    cleanup();
    for (const spy of spies) spy.mockRestore();
  });

  const ring = () => {
    const { ring: beat } = alarm!;
    alarm = null;
    act(beat);
  };

  // 타이머는 소수점 아래를 버려 분이 바뀌기 바로 전에 깨기도 한다. 깨어난 뒤 시각을 몇 번 읽는데, 그 사이 어디서 분이 바뀔지 모른다.
  test.each([0, 1, 2, 3, 4, 5])(
    '타이머가 조금 일찍 깨고 시각을 %d번 읽은 뒤 분이 바뀌어도, 다음 분까지 기다리지 않고 바뀐 분을 준다',
    (reads) => {
      const { result } = renderHook(() => useServerNow(`2026-11-23T04:0${reads}:55Z`, 'minute'));
      expect(result.current).toBe(instantMilliseconds(`2026-11-23T04:0${reads}:00Z`));
      expect(alarm!.after).toBe(TURN);

      clock = TURN - 0.3;
      leap = { reads, to: TURN + 0.2 };
      ring();
      // 아직 분이 바뀌기 전이라고 보았으면 곧 다시 깬다.
      leap = null;
      clock = TURN + 50;
      if (alarm!.after < 50) ring();
      expect(result.current).toBe(instantMilliseconds(`2026-11-23T04:0${reads + 1}:00Z`));
      expect(alarm!.after).toBeGreaterThan(50_000);
    }
  );
});
