import { describe, expect, test } from 'bun:test';

import { unsetAction, unsetBusinessName, unsetCauseText } from './present-unset';

const item = {
  workspaceId: '5',
  registeredBusinessId: '11',
  businessNumber: '9000000016',
  registeredAt: '2026-12-10T00:00:00Z',
  label: null,
  supplier: 'unobserved' as const
};

describe('지역 정할 사업장 줄의 말', () => {
  test('상호가 없으면 사업자번호로 부른다', () => {
    expect(unsetBusinessName(item)).toBe('900-00-00016');
    expect(unsetBusinessName({ ...item, label: '가나식품' })).toBe('가나식품');
  });

  test('명단에 없는 번호와 기록이 끊긴 업체를 다른 원인으로 적는다', () => {
    expect(unsetCauseText('unobserved')).toBe('투찰 기록에서 아직 못 찾음');
    expect(unsetCauseText('linked')).toBe('최근 12개월 투찰 없음');
    expect(unsetCauseText('conflict')).toBe('eaT 업체가 둘');
  });

  test('업체가 둘이면 지역보다 업체를 먼저 정하게 보낸다', () => {
    expect(unsetAction('conflict')).toBe('settle-firm');
    expect(unsetAction('unobserved')).toBe('pick-area');
    expect(unsetAction('linked')).toBe('pick-area');
  });
});
