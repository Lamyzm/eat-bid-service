import { describe, expect, test } from 'bun:test';

import { BUSINESS_TILE } from '../_business/utils/tile';
import { EXTENSION_TILE } from '../_extension/utils/tile';
import { PASS_TILE } from '../_pass/utils/tile';
import { connectionDays, connectionText, setupSteps } from './readiness-view';

const connected = { businessId: '1', firstEatObservedAt: '2026-12-15T01:00:00Z' };
const waiting = { businessId: '2', firstEatObservedAt: null };
const ACTIVE = { state: 'active', expiresOn: '2027-01-31', endingSoon: false } as const;

describe('사업장별 크롬 확장 연결', () => {
  test('연결된 날을 한국 날짜로 적고, 아직이면 연결 전, 못 읽었으면 모른다고 표시한다', () => {
    const days = connectionDays([connected, waiting]);
    expect(connectionText(days.get('1'))).toBe('연결됨 12-15');
    expect(connectionText(days.get('2'))).toBe('연결 전');
    expect(connectionText(undefined)).toBe('–');
  });

  test('한국 시각으로 날이 바뀐 연결은 다음 날로 적는다', () => {
    const days = connectionDays([{ businessId: '1', firstEatObservedAt: '2026-12-15T15:30:00Z' }]);
    expect(days.get('1')).toBe('12-16');
  });
});

function states(input: Parameters<typeof setupSteps>[0]) {
  return setupSteps(input).map(({ label, state }) => `${label} ${state}`);
}

describe('준비 단계', () => {
  test('차례는 사업장, 이용권, 크롬 확장이고 끝나지 않은 첫 단계가 지금 할 일이다', () => {
    expect(states({ businessCount: 0, pass: { state: 'none' }, connections: [] })).toEqual([
      '사업장 current',
      '이용권 later',
      '크롬 확장 later'
    ]);
    expect(states({ businessCount: 1, pass: { state: 'none' }, connections: [waiting] })).toEqual([
      '사업장 done',
      '이용권 current',
      '크롬 확장 later'
    ]);
  });

  test('이용권보다 확장을 먼저 연결해도 끝난 단계는 끝남으로 남는다', () => {
    expect(states({ businessCount: 1, pass: { state: 'none' }, connections: [connected] })).toEqual(
      ['사업장 done', '이용권 current', '크롬 확장 done']
    );
  });

  test('한 곳이라도 연결 전이면 크롬 확장이 지금 할 일이고, 모두 끝나면 단계가 없다', () => {
    expect(
      states({ businessCount: 2, pass: ACTIVE, connections: [connected, waiting] }).at(-1)
    ).toBe('크롬 확장 current');
    expect(setupSteps({ businessCount: 1, pass: ACTIVE, connections: [connected] })).toEqual([]);
  });
});

test('준비 단계가 펼치는 칸은 실제 칸의 이름과 같다', () => {
  const steps = setupSteps({ businessCount: 0, pass: { state: 'none' }, connections: [] });
  expect(steps.map(({ tileId }): string => tileId)).toEqual([
    BUSINESS_TILE.id,
    PASS_TILE.id,
    EXTENSION_TILE.id
  ]);
});
