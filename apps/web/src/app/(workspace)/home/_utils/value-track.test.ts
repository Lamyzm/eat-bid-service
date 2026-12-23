import { describe, expect, test } from 'bun:test';

import { openedRow, value } from '../__fixtures__/home';
import { openedNoticesOfHome } from './notices';
import { valueTrack } from './value-track';

type Row = Parameters<typeof openedRow>[0];

function trackOf(state: Row['state']) {
  const [notice] = openedNoticesOfHome([openedRow({ state })]);
  if (notice === undefined) throw new Error('공고가 없다');
  return valueTrack(notice);
}

const own = (rate: string) => ({ value: value(rate), belowFloor: true, won: false });

describe('공고 한 줄의 값 자리', () => {
  test('어느 공고든 낙찰값은 같은 자리에 선다', () => {
    const at = (rate: string) =>
      trackOf({ outcome: { state: 'awarded', winning: value(rate) } })?.winning;
    expect(at('89.5000')).toBe(at('97.1234'));
    expect(at('89.5000')).toBeCloseTo(33.33, 2);
  });

  test('하한보다 위의 값은 하한보다 오른쪽이고 낙찰값보다 낮은 값은 왼쪽이다', () => {
    const track = trackOf({});
    expect(track?.floor).toBeLessThan(track?.eatbid[0] ?? 0);
    expect(track?.eatbid[0]).toBeLessThan(track?.winning ?? 0);
    expect(track?.mine[0]).toBeGreaterThan(track?.winning ?? 100);
  });

  test('자릿수를 빠뜨린 투찰처럼 먼 값은 끝에 멈춘다', () => {
    expect(trackOf({ own: own('8.8000') })?.mine).toEqual([1]);
    expect(trackOf({ own: own('130.0000') })?.mine).toEqual([99]);
  });

  test('낙찰값을 모르는 공고는 줄을 그리지 않고 하한을 모르면 하한만 뺀다', () => {
    expect(trackOf({ result: 'failed', outcome: { state: 'failed' } })).toBeNull();
    expect(trackOf({ floor: null })?.floor).toBeNull();
  });
});
