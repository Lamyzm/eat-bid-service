import { describe, expect, test } from 'bun:test';

import { todayResponse } from '@/app/(workspace)/analysis/(tabs)/__fixtures__/today-intake';
import { presentTodaySidos, quartilesOf } from './present-today-sidos';

describe('오늘 시도별 새 공고', () => {
  test('건수 있는 시도 사이 순위로 네 단계를 매기고 같은 건수는 같은 단계다', () => {
    const quartiles = quartilesOf([0, 1, 1, 1, 2, 3, 5, 10]);
    expect(quartiles.get(0)).toBeUndefined();
    expect(quartiles.get(1)).toBe(1);
    expect(quartiles.get(2)).toBe(2);
    expect(quartiles.get(10)).toBe(4);
  });

  test('시도 목록은 코드 차례이고 고른 시도와 이름을 함께 낸다', () => {
    const view = presentTodaySidos(todayResponse('notices').bySido, '30');
    expect(view.items).toHaveLength(17);
    expect(view.items[0]).toMatchObject({ name: '서울', countText: '0건', step: 'none' });
    expect(view.items.find((item) => item.selected)?.name).toBe('대전');
    expect(view.selectedName).toBe('대전');
    expect(view.shapes.find((shape) => shape.id === '30')?.label).toBe('대전, 오늘 새 공고 10건');
  });

  test('범례는 0건과 실제로 든 건수 범위만 적는다', () => {
    const view = presentTodaySidos(todayResponse('notices').bySido, null);
    expect(view.legend.map((step) => step.label)).toEqual(['0건', '1건', '2~3건', '5~10건']);
    expect(view.selectedName).toBeNull();
  });

  test('시도로 옮기지 못한 줄이 있으면 지역 모름 건수를 남긴다', () => {
    const bySido = { ...todayResponse('notices').bySido, unknownRegionCount: 2 };
    expect(presentTodaySidos(bySido, null).unknownText).toBe('지역 모름 2건');
    expect(presentTodaySidos(todayResponse('notices').bySido, null).unknownText).toBeNull();
  });
});
