import { describe, expect, test } from 'bun:test';

import { openingsResponse, sidoRow } from '@/app/(workspace)/home/__fixtures__/national';
import { mapHint, openingsTitle, openingsView } from './present-openings';

function dayOf(input: Parameters<typeof openingsResponse>[0] = {}) {
  const view = openingsView(openingsResponse(input));
  if (view.kind !== 'day') throw new Error('개찰하는 날의 칸이 아니다');
  return view;
}

describe('오늘 전국 개찰 칸', () => {
  test('시도마다 서버가 센 수를 그대로 쓰고 가장 많은 곳을 1로 본 비율을 낸다', () => {
    const { total, sidos } = dayOf();
    expect(total).toBe(3567);
    expect(sidos[0]).toMatchObject({ name: '경기', count: 669, share: 1, step: 5 });
    expect(sidos.find(({ name }) => name === '전남광주')?.shapeKeys).toEqual([
      'south-jeolla',
      'gwangju'
    ]);
    expect(sidos.map(({ step }) => step)).toEqual([5, 5, 4, 4, 4, 4, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1]);
  });

  test('오늘 개찰이 없으면 다음 개찰일의 이름을 제목에 쓴다', () => {
    expect(openingsTitle(dayOf())).toBe('오늘 전국 개찰');
    expect(openingsTitle(dayOf({ day: '2026-11-24', today: false }))).toBe('내일 전국 개찰');
    expect(openingsTitle(dayOf({ day: '2026-11-27', today: false }))).toBe('금요일 전국 개찰');
    expect(openingsTitle(dayOf({ day: '2026-12-04', today: false }))).toBe('12월 4일 전국 개찰');
  });

  test('읽는 동안과 두 주 안에 개찰이 없는 때는 오늘로 부른다', () => {
    const none = openingsView({ kind: 'none', meta: openingsResponse().meta });
    expect(none).toEqual({ kind: 'none' });
    expect(openingsTitle(none)).toBe('오늘 전국 개찰');
    expect(openingsTitle(null)).toBe('오늘 전국 개찰');
  });

  test('지역을 읽지 못한 공고 수를 버리지 않고 이름 없는 시도도 줄로 남긴다', () => {
    const { sidos, unknownRegionCount } = dayOf({
      bySido: {
        sidos: [
          { ...sidoRow('99', '', 3, []), sido: { ...sidoRow('99', '', 3, []).sido, label: null } }
        ],
        unknownRegionCount: 12
      }
    });
    expect(unknownRegionCount).toBe(12);
    expect(sidos).toEqual([
      { id: '99', name: '지역 모름', count: 3, shapeKeys: [], share: 1, step: 5 }
    ]);
  });

  test('지도 안내는 지역을 골랐는지에 따라 누르면 일어날 일을 말하고, 결과가 없는 날은 무엇을 센 수인지 말한다', () => {
    expect(mapHint(dayOf(), null)).toBe('지역을 누르면 그 지역 결과만 나와요');
    expect(mapHint(dayOf(), '경남')).toBe('경남을 다시 누르면 전국 결과가 나와요');
    expect(mapHint(dayOf(), '경기')).toBe('경기를 다시 누르면 전국 결과가 나와요');
    expect(mapHint(dayOf({ day: '2026-11-24', today: false }), '경남')).toBe(
      '지역별 개찰 예정 공고 수예요'
    );
  });

  test('시도가 하나도 없으면 0으로 나누지 않는다', () => {
    const { sidos } = dayOf({ total: 4, bySido: { sidos: [], unknownRegionCount: 4 } });
    expect(sidos).toEqual([]);
  });
});
