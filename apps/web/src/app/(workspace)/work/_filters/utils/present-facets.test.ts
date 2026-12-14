import { describe, expect, test } from 'bun:test';

import {
  WORK_BUSINESSES,
  WORK_BUSINESS_AREAS,
  WORK_FACETS
} from '@/app/(workspace)/work/__fixtures__/work-board';
import {
  presentWorkAreas,
  presentWorkBusinesses
} from '@/app/(workspace)/work/_utils/present-work-businesses';
import { presentFacets } from './present-facets';

const businesses = presentWorkBusinesses(WORK_BUSINESSES, WORK_BUSINESS_AREAS);
const areas = presentWorkAreas(WORK_BUSINESS_AREAS);
const none = { businessIds: [], eligibilityAreaIds: [], items: [] };

describe('조건 판 묶음(present-facets)', () => {
  test('조건 판은 사업장·지역·품목 세 묶음이다', () => {
    const groups = presentFacets({ facets: WORK_FACETS, businesses, areas, conditions: none });
    expect(groups.map((group) => group.legend)).toEqual(['사업장', '지역', '품목']);
  });

  test('넣을 지역이 미정인 사업장은 사업장 묶음 아래쪽에 두고 지역 미정 표지를 단다', () => {
    const [business] = presentFacets({ facets: WORK_FACETS, businesses, areas, conditions: none });
    expect(business!.rows).toHaveLength(10);
    expect(business!.rows.map((row) => row.areaUnset)).toEqual([
      ...Array<boolean>(8).fill(false),
      true,
      true
    ]);
    const unset = businesses.filter((entry) => !entry.receiving).map((entry) => entry.id);
    expect(business!.rows.slice(8).map((row) => row.value)).toEqual(unset);
  });

  test('아무것도 고르지 않으면 모든 칸이 켜져 있다', () => {
    const [business] = presentFacets({ facets: WORK_FACETS, businesses, areas, conditions: none });
    expect(business!.rows.every((row) => row.checked)).toBe(true);
  });

  test('켠 칸을 끄면 남는 칸이 모두 0건일 때만 막는다', () => {
    const groups = presentFacets({
      facets: WORK_FACETS,
      businesses,
      areas,
      conditions: { ...none, items: ['육류', '농산물'] }
    });
    const item = groups.find((group) => group.id === 'item')!;
    const meat = item.rows.find((row) => row.value === '육류')!;
    const produce = item.rows.find((row) => row.value === '농산물')!;
    expect(meat.resultCount).toBe(0);
    expect(produce.resultCount).not.toBe(0);
  });

  test('목록이 0건이 아니면 꺼진 칸은 막지 않는다', () => {
    const groups = presentFacets({
      facets: WORK_FACETS,
      businesses,
      areas,
      conditions: { ...none, items: ['육류'] }
    });
    const item = groups.find((group) => group.id === 'item')!;
    expect(item.rows.filter((row) => !row.checked).every((row) => row.resultCount !== 0)).toBe(
      true
    );
  });

  test('숫자를 못 읽었으면 어느 칸도 막지 않는다', () => {
    const groups = presentFacets({ facets: null, businesses, areas, conditions: none });
    expect(groups.flatMap((group) => group.rows).every((row) => row.resultCount !== 0)).toBe(true);
  });

  test('지역과 품목 칸에는 지역 미정 표지가 없다', () => {
    const groups = presentFacets({ facets: WORK_FACETS, businesses, areas, conditions: none });
    expect(
      groups
        .slice(1)
        .flatMap((group) => group.rows)
        .some((row) => row.areaUnset)
    ).toBe(false);
  });
});
