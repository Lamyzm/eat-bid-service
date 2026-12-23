import { describe, expect, test } from 'bun:test';

import { openedRow, value } from '../__fixtures__/home';
import { openedNoticesOfHome } from './notices';
import { valueTrack, type TrackMark, type TrackTone } from './value-track';

type Row = Parameters<typeof openedRow>[0];

const nameOf = (businessId: string) => `사업장 ${businessId}`;

function trackOf(...states: readonly Row['state'][]): readonly TrackMark[] | null {
  const [notice] = openedNoticesOfHome(
    states.map((state, index) => openedRow({ businessId: String(index + 1), state }))
  );
  if (notice === undefined) throw new Error('공고가 없다');
  return valueTrack(notice, nameOf);
}

function placeOf(track: readonly TrackMark[] | null, tone: TrackTone): number {
  const mark = track?.find((each) => each.tone === tone);
  if (mark === undefined) throw new Error(`${tone} 점이 없다`);
  return mark.place;
}

const own = (rate: string) => ({ value: value(rate), belowFloor: true, won: false });
const replay = (rate: string) => ({
  state: 'value' as const,
  value: value(rate),
  modelId: 'k2' as const,
  won: false,
  inSample: false
});

describe('공고 한 줄의 값 자리', () => {
  test('어느 공고든 낙찰값은 같은 자리에 선다', () => {
    const at = (rate: string) =>
      placeOf(trackOf({ outcome: { state: 'awarded', winning: value(rate) } }), 'winning');
    expect(at('89.5000')).toBe(at('97.1234'));
    expect(at('89.5000')).toBeCloseTo(33.33, 2);
  });

  test('하한보다 위의 값은 하한보다 오른쪽이고 낙찰값보다 낮은 값은 왼쪽이다', () => {
    const track = trackOf({});
    expect(placeOf(track, 'floor')).toBeLessThan(placeOf(track, 'eatbid'));
    expect(placeOf(track, 'eatbid')).toBeLessThan(placeOf(track, 'winning'));
    expect(placeOf(track, 'mine')).toBeGreaterThan(placeOf(track, 'winning'));
  });

  test('자릿수를 빠뜨린 투찰처럼 먼 값은 끝에 멈추고 도움말은 넣은 값 그대로다', () => {
    const low = trackOf({ own: own('8.8000') })?.find((mark) => mark.tone === 'mine');
    expect(low).toMatchObject({ place: 1, tip: '사업장 1 8.800%' });
    expect(placeOf(trackOf({ own: own('130.0000') }), 'mine')).toBe(99);
  });

  test('낙찰값을 모르는 공고는 줄을 그리지 않고 하한을 모르면 하한만 뺀다', () => {
    expect(trackOf({ result: 'failed', outcome: { state: 'failed' } })).toBeNull();
    expect(trackOf({ floor: null })?.map((mark) => mark.tone)).toEqual([
      'winning',
      'eatbid',
      'mine'
    ]);
  });

  test('사업장마다 eatbid 값이 다르면 점마다 어느 사업장의 값인지 말하고, 같으면 하나만 찍는다', () => {
    const eatbidTips = (...rates: readonly string[]) =>
      trackOf(...rates.map((rate) => ({ replay: replay(rate) })))
        ?.filter((mark) => mark.tone === 'eatbid')
        .map((mark) => mark.tip.replace(/ [\d.]+%$/, ''));
    expect(eatbidTips('89.7000', '89.7000')).toEqual(['eatbid 값']);
    expect(eatbidTips('89.7000', '89.8000')).toEqual(['사업장 1 eatbid 값', '사업장 2 eatbid 값']);
  });
});
