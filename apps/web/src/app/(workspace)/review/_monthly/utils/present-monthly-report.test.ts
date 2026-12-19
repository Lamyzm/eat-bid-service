import { describe, expect, test } from 'bun:test';

import {
  BUSINESS_NAMES,
  QUALIFIED,
  reportRow,
  twelveBusinesses
} from '@/app/(workspace)/review/__fixtures__/monthly-report';

import { ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import { withReplayValue } from '@/entities/auction-ledger/utils/replay-values';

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
  test('사업장 12곳을 등록 순서로 세우고 사업장마다 셈한 공고와 내 값·eatbid 값 낙찰 건수를 센다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    expect(view.title).toBe('11월 리포트');
    expect(view.periodText).toBe('개찰일 11월 1일~30일');
    expect(view.businesses.map((line) => line.name)).toEqual([...BUSINESS_NAMES]);
    const fifth = view.businesses[4];
    expect(fifth?.counted).toBe(5);
    expect(fifth?.mine.count).toBe(3);
    expect(fifth?.ours.count).toBe(2);
    expect(fifth?.mine.amountText).toBe('268만 원');
    // eatbid 값이 없는 사업장도 실제 낙찰은 센다(PDR-0034). eatbid 칸은 0건이 아니라 빈칸이다.
    const last = view.businesses[11];
    expect(last?.counted).toBe(12);
    expect(last?.mine.count).toBe(6);
    expect(last?.noValue).toBe(true);
    expect(fifth?.noValue).toBe(false);
  });

  test('머리 줄은 공고 기준이고 셈 밖 까닭의 합이 넣은 공고 빼기 셈한 공고와 같다', () => {
    const view = presentMonthlyReport(twelveBusinesses(), '2026-11');
    // 셈할 공고 1+…+12 = 78건(12번째 사업장 12건은 eatbid 값이 없어도 센다), 사업장마다 적격심사 1건·결과 모름 1건.
    expect(view.counted).toBe(78);
    expect(view.placed).toBe(78 + 24);
    expect(view.exclusions.map((item) => [item.word, item.count])).toEqual([
      ['최저가 낙찰이 아닌 공고', 12],
      ['결과 모름', 12]
    ]);
    expect(view.withoutValue).toBe(12);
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
    // eatbid 값이 없다는 것은 셈 밖 까닭이 아니다 — 실제 낙찰은 값 유무와 상관없이 센다(PDR-0034).
    expect(
      exclusionOf(reportRow({ eatbid: { state: 'none', reason: 'not-computed' } }))
    ).toBeNull();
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
    // 결과 말은 결과 화면 칩과 같은 낱말 갈래다(낙찰·하한 위·하한미달).
    expect(notices[1]?.mineResult).toBe('above');
    expect(notices[0]?.oursResult).toBe('above');
  });

  test('다시 계산한 값이 표본 안 달의 값이면 그 공고와 그 달에 표지를 단다', () => {
    const row = withReplayValue({
      ...reportRow({ openedMonth: '2026-11', openedAt: '2026-11-03T02:00:00Z' }),
      replay: {
        state: 'value',
        value: ledgerValue('89.3000'),
        modelId: 'k2',
        won: true,
        inSample: true
      }
    });
    const view = presentMonthlyReport(
      [{ businessId: '3', name: '가온축산', rows: [row] }],
      '2026-11'
    );
    const line = view.businesses[0];
    expect(line?.notices[0]?.oursInSample).toBe(true);
    expect(line?.notices[0]?.oursResult).toBe('won');
    expect(line?.months[0]?.inSample).toBe(true);
  });
});
