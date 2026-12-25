import { describe, expect, test } from 'bun:test';

import {
  area,
  areaRow,
  assignment,
  notice
} from '@/app/(admin)/admin/value-orders/__fixtures__/value-orders';

import {
  areaListText,
  assignmentResult,
  averageOpenedText,
  businessName,
  changeText,
  customerName,
  monthChoices,
  noticeName,
  noticeResult,
  orderName,
  periodText,
  uniqueNotices,
  winsPerThousandText,
  wonText
} from './present-value-orders';

describe('값 배정 기간', () => {
  test('이번 달은 오늘까지, 지난달은 끝 날까지 적는다', () => {
    expect(periodText('2026-12', '2026-12-25T03:00:00Z')).toBe('2026년 12월 1일~25일');
    expect(periodText('2026-11', '2026-12-25T03:00:00Z')).toBe('2026년 11월 1일~30일');
  });

  test('오늘은 한국 날짜로 읽는다', () => {
    expect(periodText('2026-12', '2026-11-30T15:00:00Z')).toBe('2026년 12월 1일');
  });

  test('첫 값이 나간 달부터 이번 달까지를 최근 순으로 고른다', () => {
    expect(monthChoices('2025-11', '2026-01-10T00:00:00Z')).toEqual([
      '2026-01',
      '2025-12',
      '2025-11'
    ]);
    expect(monthChoices(null, '2026-01-10T00:00:00Z')).toEqual([]);
  });
});

describe('값 배정 이름과 숫자', () => {
  test('모르는 이름은 번호나 코드로 부른다', () => {
    expect(businessName({ label: null, businessNumber: '1000000014' })).toBe('100-00-00014');
    expect(customerName({ workspaceId: '7', name: { kind: 'unnamed' } })).toBe('고객 7');
    expect(
      customerName({
        workspaceId: '7',
        name: { kind: 'business', label: '가나푸드', otherBusinessCount: 2 }
      })
    ).toBe('가나푸드 외 2곳');
    expect(areaListText(null, 0)).toBe('지역 모름');
    expect(areaListText(area('3', null), 2)).toBe('지역 코드 X3 외 2곳');
    expect(noticeName(notice({ organizationLabel: null, itemLabel: null }))).toBe(
      '이름을 모르는 공고'
    );
  });

  test('저장된 기대가 없으면 줄표를, 있으면 1,000건당 건수를 적는다', () => {
    expect(winsPerThousandText(null)).toBe('–');
    expect(winsPerThousandText('0.0231')).toBe('23.1건');
  });

  test('첫 번째와 견준 차이는 늘어남·줄어듦·같음을 가른다', () => {
    expect([changeText(-20), changeText(3), changeText(0), changeText(null)]).toEqual([
      '−20%',
      '+3%',
      '같음',
      '–'
    ]);
  });

  test('금액은 0뿐인 전 단위만 뗀다', () => {
    expect(wonText('8578730.00')).toBe('8,578,730원');
  });

  test('열 번째 뒤의 순서는 숫자로 적는다', () => {
    expect([orderName(1), orderName(10), orderName(11)]).toEqual(['첫 번째', '열 번째', '11번째']);
  });

  test('공고마다 연 사업장은 나간 값을 공고 수로 나눈다', () => {
    expect(averageOpenedText(areaRow({ assignmentCount: 12, noticeCount: 5 }))).toBe('2.4곳');
  });
});

describe('값 배정 결과', () => {
  test('넣지 않은 공고와 명단을 읽지 못한 공고를 다른 업체 낙찰로 적지 않는다', () => {
    expect(assignmentResult('not-bid').text).toBe('안 넣음');
    expect(assignmentResult('unknown').text).toBe('–');
    expect(assignmentResult('failed').text).toBe('유찰');
    expect(assignmentResult('pending').text).toBe('결과 전');
    expect(noticeResult(notice({ result: { state: 'unknown' } }))).toEqual({
      won: false,
      text: '–'
    });
  });

  test('값을 받은 사업장이 낙찰하면 그 이름을 적는다', () => {
    const view = noticeResult(
      notice({
        result: { state: 'won', registeredBusinessId: '12' },
        assignments: [
          assignment(),
          assignment({ registeredBusinessId: '12', label: '다라식품', sequence: 2, result: 'won' })
        ]
      })
    );
    expect(view).toEqual({ won: true, winner: '다라식품', text: '낙찰' });
  });
});

test('이어 읽은 쪽에 겹친 공고는 한 번만 보이고 고객이 다르면 따로 센다', () => {
  const first = notice();
  const other = notice({ customer: { workspaceId: '2', name: { kind: 'unnamed' } } });
  expect(uniqueNotices([[first, other], [first]])).toEqual([first, other]);
});
