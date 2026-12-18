import { describe, expect, test } from 'bun:test';

import { connectedDayText, currentStep, extensionRow, passRow } from './readiness-view';

describe('준비 순서 이용권 줄', () => {
  test('이용권이 없으면 끝나지 않았고 무엇이 열리는지 사실 한 줄을 둔다', () => {
    expect(passRow({ state: 'none' })).toEqual({
      status: '이용권 없음',
      done: false,
      expiresOn: null,
      fact: '이용권이 생기면 eaT 화면에 값이 나와요',
      renewal: null
    });
  });

  test('이용 중이면 끝났고 만료 7일 안이면 상태 말이 만료 7일 전이다', () => {
    expect(passRow({ state: 'active', expiresOn: '2027-03-31', endingSoon: false }).status).toBe(
      '이용 중'
    );
    const soon = passRow({ state: 'active', expiresOn: '2026-12-20', endingSoon: true });
    expect(soon.status).toBe('만료 7일 전');
    expect(soon.done).toBe(true);
    expect(soon.expiresOn).toBe('2026-12-20');
    // 금액·계좌·청구서 없이 연장 길 한 마디만 둔다(10-next-batch §10.5 1번).
    expect(soon.renewal).toBe('입금 확인 뒤 연장');
  });

  test('만료한 이용권은 끝나지 않은 줄이고 만료일을 남긴다', () => {
    expect(passRow({ state: 'ended', expiresOn: '2026-12-01' })).toEqual({
      status: '이용권 만료',
      done: false,
      expiresOn: '2026-12-01',
      fact: null,
      renewal: '입금 확인 뒤 연장'
    });
  });
});

describe('준비 순서 크롬 확장 줄', () => {
  test('연결 날짜는 KST 짧은 날짜다', () => {
    expect(connectedDayText('2026-12-14T15:30:00Z')).toBe('12-15');
  });

  test('사업장이 없거나 아무 곳도 연결하지 않았으면 연결 전이다', () => {
    expect(extensionRow([]).status).toBe('연결 전');
    expect(extensionRow([]).done).toBe(false);
    expect(extensionRow([{ businessId: '1', firstEatObservedAt: null }]).status).toBe('연결 전');
  });

  test('한 곳이면 연결 날짜를 줄에 바로 쓴다', () => {
    const row = extensionRow([{ businessId: '1', firstEatObservedAt: '2026-12-15T01:00:00Z' }]);
    expect(row.status).toBe('연결됨 12-15');
    expect(row.done).toBe(true);
  });

  test('여럿이면 N곳 중 M곳 연결이고 사업장별 날짜를 표 칸에 넘긴다', () => {
    const row = extensionRow([
      { businessId: '1', firstEatObservedAt: '2026-12-15T01:00:00Z' },
      { businessId: '2', firstEatObservedAt: null },
      { businessId: '3', firstEatObservedAt: '2026-12-16T01:00:00Z' }
    ]);
    expect(row.status).toBe('3곳 중 2곳 연결');
    expect(row.done).toBe(false);
    expect(row.byBusiness.get('1')).toBe('12-15');
    expect(row.byBusiness.get('2')).toBeNull();
  });
});

describe('준비 순서 지금 줄', () => {
  test('끝나지 않은 첫 줄을 고르고 모두 끝나면 없다', () => {
    expect(currentStep({ businessCount: 0, passDone: true, extensionDone: true })).toBe('business');
    expect(currentStep({ businessCount: 2, passDone: false, extensionDone: false })).toBe('pass');
    expect(currentStep({ businessCount: 2, passDone: true, extensionDone: false })).toBe(
      'extension'
    );
    expect(currentStep({ businessCount: 2, passDone: true, extensionDone: true })).toBeNull();
  });
});
