import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { serverNow, serverNowAtFirst, untilNextStep } from './server-clock';

const at = instantMilliseconds;

describe('서버가 답한 시각으로 세는 지금', () => {
  test('답을 처음 본 순간부터 흐른 시간만 더해 PC 시계가 틀려도 맞는다', () => {
    const asOf = '2026-11-23T01:42:00Z';
    expect(serverNow(asOf, 5_000, 1_000)).toBe(at(asOf));
    expect(serverNow(asOf, 65_400, 1_000)).toBe(at('2026-11-23T01:43:00Z'));
  });

  test('같은 답으로 화면을 다시 열어도 처음으로 돌아가지 않는다', () => {
    const asOf = '2026-11-23T01:50:00Z';
    serverNow(asOf, 1_000, 1_000);
    serverNow(asOf, 31_000, 1_000);
    expect(serverNow(asOf, 32_000, 1_000)).toBe(at('2026-11-23T01:50:31Z'));
  });

  test('단위보다 잘게 바뀌지 않아 분만 보이는 칸은 분마다 한 번 다시 그린다', () => {
    const asOf = '2026-11-23T02:00:40Z';
    expect(serverNowAtFirst(asOf, 60_000)).toBe(at('2026-11-23T02:00:00Z'));
    expect(serverNow(asOf, 0, 60_000)).toBe(at('2026-11-23T02:00:00Z'));
    expect(serverNow(asOf, 19_999, 60_000)).toBe(at('2026-11-23T02:00:00Z'));
    expect(serverNow(asOf, 20_000, 60_000)).toBe(at('2026-11-23T02:01:00Z'));
  });

  test('다음에 바뀔 때까지만 기다려, 분만 보이는 칸은 초마다 깨어나지 않는다', () => {
    const asOf = '2026-11-23T03:00:40Z';
    expect<number>(untilNextStep(asOf, 5_000, 60_000)).toBe(20_000);
    expect<number>(untilNextStep(asOf, 5_250, 1_000)).toBe(750);
    expect<number>(untilNextStep(asOf, 25_000, 60_000)).toBe(60_000);
  });
});
