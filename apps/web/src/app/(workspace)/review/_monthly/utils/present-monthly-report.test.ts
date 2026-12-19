import { describe, expect, test } from 'bun:test';

import {
  BUSINESS_NAMES,
  QUALIFIED,
  reportRow,
  twelveBusinesses
} from '@/app/(workspace)/review/__fixtures__/monthly-report';

import { presentMonthlyReport } from './present-monthly-report';
import { exclusionOf } from './report-scope';

const shared = (businessId: string) =>
  reportRow({
    businessId,
    auctionId: 'same',
    openedMonth: '2026-11',
    openedAt: '2026-11-03T02:00:00Z'
  });

describe('월별 보고 숫자', () => {
  test('사업장 12곳을 등록 순서로 세우고 사업장마다 셈한 공고와 내 값·eatbid 값 낙찰 건수를 같은 공고 위에서 센다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    expect(view.title).toBe('11월 리포트');
    expect(view.periodText).toBe('개찰일 11월 1일~30일');
    expect(view.businesses.map((line) => line.name)).toEqual([...BUSINESS_NAMES]);
    const fifth = view.businesses[4];
    expect(fifth?.counted).toBe(5);
    expect(fifth?.mine.count).toBe(3);
    expect(fifth?.ours.count).toBe(2);
    expect(fifth?.mine.amountText).toBe('268만 원');
    // 이용권 밖 사업장은 셈한 공고가 없다 — eatbid 쪽 0건을 진 것으로 세지 않는다.
    expect(view.businesses[11]?.counted).toBe(0);
  });

  test('머리 줄은 공고 기준이고 셈 밖 까닭의 합이 넣은 공고 빼기 셈한 공고와 같다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    // 셈할 공고 1+…+11 = 66건, 12번째 사업장의 이용권 밖 12건, 사업장마다 적격심사 1건·결과 모름 1건.
    expect(view.counted).toBe(66);
    expect(view.placed).toBe(66 + 12 + 24);
    expect(view.exclusions.map((item) => [item.word, item.count])).toEqual([
      ['최저가 낙찰이 아닌 공고', 12],
      ['결과 모름', 12],
      ['그때 값을 받을 수 없던 공고', 12]
    ]);
    expect(view.exclusions.reduce((sum, item) => sum + item.count, 0)).toBe(view.excluded);
  });

  test('합계는 공고 기준이라 집 사업장 둘이 같은 공고를 넣어도 한 번만 센다', () => {
    const view = presentMonthlyReport(
      [
        { businessId: '1', name: '가온축산', rows: [shared('1')] },
        { businessId: '2', name: '한빛유통', rows: [shared('2')] }
      ],
      '2026-11'
    );
    expect(view.businesses.map((line) => line.ours.count)).toEqual([1, 1]);
    expect(view.total?.counted).toBe(1);
    expect(view.total?.ours.count).toBe(1);
    expect(view.placed).toBe(1);
  });

  test('펼친 표는 셈한 공고가 있던 달을 최근 달부터 싣고 보고 달 뒤의 달은 싣지 않는다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    expect(view.businesses[0]?.months.map((line) => [line.label, line.counted])).toEqual([
      ['11월', 1],
      ['10월', 1]
    ]);
    expect(
      presentMonthlyReport(twelveBusinesses(), '2026-10').businesses[0]?.months.map(
        (line) => line.label
      )
    ).toEqual(['10월']);
  });

  test('낙찰방식을 모르면 최저가 낙찰로 추측하지 않고 따로 세며, 다른 낙찰방식은 최저가 낙찰이 아닌 공고다', () => {
    expect(exclusionOf(reportRow({ awardMethod: null }))).toBe('award-method-unknown');
    expect(exclusionOf(reportRow({ awardMethod: QUALIFIED }))).toBe('not-lowest-price');
    expect(exclusionOf(reportRow({ outcome: { state: 'failed' } }))).toBe('failed');
    expect(exclusionOf(reportRow({ eatbid: { state: 'none', reason: 'not-computed' } }))).toBe(
      'no-value'
    );
    expect(exclusionOf(reportRow({}))).toBeNull();
  });

  test('셈한 공고 목록은 개찰이 늦은 것이 위이고 내 금액과 eatbid 값이 다르면 표시한다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    const notices = view.businesses[2]?.notices ?? [];
    expect(notices.map((notice) => notice.dayText)).toEqual([
      '11.03 (화)',
      '11.02 (월)',
      '11.01 (일)'
    ]);
    expect(notices.every((notice) => notice.differs)).toBe(true);
    expect(notices[0]?.mineResult).toBe('won');
    expect(notices[1]?.oursResult).toBe('won');
  });
});
