import { describe, expect, test } from 'bun:test';

import { myAreaAwardsResponse } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentAwardGroups, presentAwards } from './present-awards';

const response = myAreaAwardsResponse({ businessIds: ['7'], cursor: null });

describe('내 지역 최근 30일 낙찰', () => {
  test('답 숫자는 쪽 줄 수가 아니라 목록 총수이고 내 지역과 기간 줄을 낸다', () => {
    const view = presentAwards(response);
    expect(view).toEqual({
      kind: 'ready',
      total: String(response.total),
      areas: '경남 김해시, 경남 양산시',
      period: '개찰일 기준 지난 30일 · 11-15 ~ 12-14'
    });
    expect(response.rows).toHaveLength(30);
  });

  test('모든 사업장의 지역을 모르면 지역 미정, 고른 지역이 모두 옛 코드면 옛 코드 지역이다', () => {
    expect(
      presentAwards({ ...response, businesses: [{ businessId: '7', areaSource: 'unset' }] })
    ).toEqual({ kind: 'area-unset' });
    const legacy = presentAwards({
      ...response,
      areas: response.areas.map((entry) => ({ ...entry, inUse: false }))
    });
    expect(legacy).toMatchObject({ kind: 'legacy-area', areas: '경남 김해시·경남 양산시' });
  });

  test('날 묶음 머리는 오늘을 붙이고, 낙찰 업체를 가릴 수 없는 줄은 이름을 짓지 않는다', () => {
    const groups = presentAwardGroups(response.rows, response.period.throughDate);
    expect(groups[0]?.head.title).toBe('오늘 12-14 (월)');
    const rows = groups.flatMap((group) => group.rows);
    expect(rows.every((row) => row.winner !== '')).toBe(true);
    expect(rows[0]?.participants).toMatch(/^\d+곳$/);
  });
});
