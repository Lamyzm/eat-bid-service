import { describe, expect, test } from 'bun:test';

import { myAreaAwardsResponse } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentAwardGroups, presentAwards } from './present-awards';

const response = myAreaAwardsResponse({ businessIds: ['7'], cursor: null });

describe('내 지역 다른 공고', () => {
  test('답 숫자는 쪽 줄 수가 아니라 목록 총수이고 내 지역과 기준 줄을 낸다', () => {
    expect(presentAwards(response)).toEqual({
      kind: 'ready',
      meta: '개찰 기준 지난 30일 · 11-15 ~ 12-14',
      total: `${response.total}건`,
      areas: '경남 김해시, 경남 양산시',
      legacy: null
    });
    expect(response.rows).toHaveLength(30);
  });

  test('지금 쓰지 않는 옛 코드 지역은 따로 한 줄로 말하고, 모두 옛 코드면 옛 코드 지역 상태다', () => {
    const [first, second] = response.areas;
    if (first === undefined || second === undefined) throw new Error('표본 지역이 둘이어야 한다.');
    const partly = presentAwards({ ...response, areas: [first, { ...second, inUse: false }] });
    expect(partly).toMatchObject({ kind: 'ready', areas: '경남 김해시', legacy: '경남 양산시' });
    const legacy = presentAwards({
      ...response,
      areas: response.areas.map((entry) => ({ ...entry, inUse: false }))
    });
    expect(legacy).toMatchObject({ kind: 'legacy-area', areas: '경남 김해시·경남 양산시' });
  });

  test('모든 사업장의 지역을 모르면 지역 미정이다', () => {
    expect(
      presentAwards({ ...response, businesses: [{ businessId: '7', areaSource: 'unset' }] }).kind
    ).toBe('area-unset');
  });

  test('날 묶음 머리는 오늘을 붙이고, 낙찰 업체를 가릴 수 없는 줄은 이름을 짓지 않는다', () => {
    const groups = presentAwardGroups(response.rows, response.period.throughDate);
    expect(groups[0]?.head.title).toBe('오늘 12-14 (월)');
    const rows = groups.flatMap((group) => group.rows);
    expect(rows.some((row) => row.winner === null)).toBe(true);
    expect(rows[0]?.participants).toMatch(/^\d+곳$/);
  });
});
