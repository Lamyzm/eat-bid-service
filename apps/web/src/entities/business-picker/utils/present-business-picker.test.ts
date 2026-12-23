import { describe, expect, test } from 'bun:test';

import {
  appliedOnClose,
  orderPickerBusinesses,
  pendingCountText,
  pendingOnOpen,
  pickerTag,
  pickerTriggerText,
  toggleAllPending,
  togglePending,
  type PickerBusiness
} from './present-business-picker';

const TWELVE: readonly PickerBusiness[] = [
  { businessId: '101', name: '해들푸드', hasRecord: true, placed: true },
  { businessId: '102', name: '도란축산', hasRecord: true },
  { businessId: '103', name: '여우비축산', hasRecord: true, placed: true },
  ...[
    '부경축산',
    '한빛푸드',
    '대동유통',
    '가람식품',
    '새벽푸드',
    '동해수산',
    '우리농산',
    '명가식품',
    '다온식자재'
  ].map((name, index) => ({ businessId: String(104 + index), name, hasRecord: false }))
];

describe('여러 곳 사업장 고르기 규칙', () => {
  test('홈·결과는 받은 차례 그대로, 공고 상세는 이 공고에 넣은 곳을 앞에 세우되 같은 무리 차례는 지킨다', () => {
    expect(
      orderPickerBusinesses('account', TWELVE)
        .map((business) => business.name)
        .slice(0, 3)
    ).toEqual(['해들푸드', '도란축산', '여우비축산']);
    expect(
      orderPickerBusinesses('auction', TWELVE)
        .map((business) => business.name)
        .slice(0, 3)
    ).toEqual(['해들푸드', '여우비축산', '도란축산']);
  });

  test('줄 표지는 홈·결과의 기록 없음과 공고 상세의 이 공고에 넣음이고, 모르는 기록은 지어내지 않는다', () => {
    expect(pickerTag('account', TWELVE[3]!)).toBe('기록 없음');
    expect(pickerTag('account', TWELVE[0]!)).toBeNull();
    expect(pickerTag('account', { businessId: '9', name: '새 업체' })).toBeNull();
    expect(pickerTag('auction', TWELVE[0]!)).toBe('이 공고에 넣음');
    expect(pickerTag('auction', TWELVE[1]!)).toBeNull();
  });

  test('홈·결과 단추 글은 전체·한 곳·처음 고른 곳 외 N곳이다', () => {
    expect(pickerTriggerText('account', [], TWELVE)).toEqual({
      lead: null,
      text: '전체 사업장 · 12곳',
      rest: null
    });
    expect(pickerTriggerText('account', ['103'], TWELVE)).toEqual({
      lead: null,
      text: '여우비축산',
      rest: null
    });
    expect(pickerTriggerText('account', ['103', '101', '112'], TWELVE)).toEqual({
      lead: null,
      text: '여우비축산',
      rest: '외 2곳'
    });
    expect(
      pickerTriggerText(
        'account',
        TWELVE.map((business) => business.businessId),
        TWELVE
      ).text
    ).toBe('전체 사업장 · 12곳');
  });

  test('공고 상세 단추 글은 한 곳이면 기준 사업장 이름표와 이름, 여럿이면 사업장 N곳이다', () => {
    expect(pickerTriggerText('auction', ['101'], TWELVE)).toEqual({
      lead: '기준 사업장',
      text: '해들푸드',
      rest: null
    });
    expect(pickerTriggerText('auction', ['101', '103', '105'], TWELVE)).toEqual({
      lead: null,
      text: '사업장 3곳',
      rest: null
    });
  });

  test('홈·결과에서 전체는 모든 줄을 체크한 채로 열고, 계정에 없는 id는 버린다', () => {
    expect(pendingOnOpen('account', [], TWELVE)).toHaveLength(12);
    expect(pendingOnOpen('account', ['999', '102'], TWELVE)).toEqual(['102']);
    expect(pendingOnOpen('auction', ['999'], TWELVE)).toEqual([]);
  });

  test('새로 고른 곳은 끝에 붙어 고른 차례가 남고, 다시 누르면 빠진다', () => {
    expect(togglePending(['103'], '101')).toEqual(['103', '101']);
    expect(togglePending(['103', '101'], '103')).toEqual(['101']);
  });

  test('전체 사업장 줄은 모두 체크면 모두 풀고, 아니면 목록 차례로 모두 고른다', () => {
    expect(
      toggleAllPending(
        TWELVE.map((business) => business.businessId),
        TWELVE
      )
    ).toEqual([]);
    expect(toggleAllPending(['105'], TWELVE)).toHaveLength(12);
  });

  test('홈·결과는 모두 고르거나 하나도 고르지 않고 닫으면 전체 사업장으로 돌아간다', () => {
    expect(appliedOnClose('account', [], TWELVE)).toEqual([]);
    expect(
      appliedOnClose(
        'account',
        TWELVE.map((business) => business.businessId),
        TWELVE
      )
    ).toEqual([]);
    expect(appliedOnClose('account', ['103', '101'], TWELVE)).toEqual(['103', '101']);
  });

  test('공고 상세는 하나도 고르지 않고 닫으면 적용하지 않는다 — 결론 줄의 기준 사업장이 있어야 한다', () => {
    expect(appliedOnClose('auction', [], TWELVE)).toBeNull();
    expect(appliedOnClose('auction', ['103', '101'], TWELVE)).toEqual(['103', '101']);
  });

  test('고른 수 글은 N곳 선택이고, 홈·결과에서 하나도 없으면 한 곳 이상 고르라고 한다', () => {
    expect(pendingCountText('account', ['101', '102'])).toBe('2곳 선택');
    expect(pendingCountText('account', [])).toBe('한 곳 이상 고르세요');
    expect(pendingCountText('auction', [])).toBe('');
  });
});
