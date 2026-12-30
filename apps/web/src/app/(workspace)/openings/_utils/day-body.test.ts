import { describe, expect, test } from 'bun:test';

import type { MyOpeningDayV1Response } from '@eatbid/contracts/api/v1/me';

import { awarded, FIXTURE_DAY, openingDay, SIDO } from '../__fixtures__/opening-day';
import { nextBody, type DayBody } from './day-body';

const mineOf = () => ({ day: FIXTURE_DAY, rows: [] }) as unknown as MyOpeningDayV1Response;

function body(over: Partial<DayBody> = {}): DayBody {
  return {
    day: FIXTURE_DAY,
    readSido: null,
    sido: null,
    opening: openingDay([awarded('1')]),
    mine: mineOf(),
    ...over
  };
}

describe('화면이 그리는 하루 짝', () => {
  test('새 날의 짝이 올 때까지 앞 그림을 둔다', () => {
    const shown = body();
    expect(nextBody(shown, null, false)).toBe(shown);
    const next = body({ day: '2026-11-24' });
    expect(nextBody(shown, next, false)).toBe(next);
  });

  test('같은 날을 다시 읽으면 본문과 내 값이 모두 온 뒤에 한 번만 바꾼다', () => {
    const shown = body();
    const half = { ...shown, opening: openingDay([awarded('1'), awarded('2')]) };
    expect(nextBody(shown, half, false)).toBe(shown);
    const whole = { ...half, mine: mineOf() };
    expect(nextBody(shown, whole, true)).toBe(whole);
  });

  test('같은 본문에서 지역만 바꾸면 기다리지 않고 바로 좁힌다', () => {
    const shown = body();
    const narrowed = nextBody(shown, { ...shown, sido: SIDO.busan }, false);
    expect(narrowed).toEqual({ ...shown, sido: SIDO.busan });
  });

  test('바뀐 것이 없으면 같은 짝을 그대로 돌려준다', () => {
    const shown = body();
    expect(nextBody(shown, { ...shown }, true)).toBe(shown);
  });
});
