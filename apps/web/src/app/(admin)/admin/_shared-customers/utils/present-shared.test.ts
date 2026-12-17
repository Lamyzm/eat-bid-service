import { describe, expect, test } from 'bun:test';

import type { OperatorSharedCounterpart } from '@/api/operator';
import {
  counterpartLine,
  percentText,
  sharedSummaryText,
  uncountableText,
  windowText
} from './present-shared';

const counterpart: OperatorSharedCounterpart = {
  customer: { workspaceId: '5', name: { kind: 'unnamed' }, standing: 'active' },
  registeredBusinessId: '51',
  businessNumber: '1248100998',
  label: '오뚜기축산',
  sharedCount: 41,
  ownAttemptCount: 212,
  counterpartAttemptCount: 60,
  ownBasis: 'bids',
  counterpartBasis: 'bids',
  lastSharedOn: '2026-12-08'
};

describe('함께 넣은 고객의 말', () => {
  test('새 고객 줄은 가장 많이 겹친 상대와 그 상태, 상대 쪽 비율, 나머지 고객 수를 쓴다', () => {
    expect(
      sharedSummaryText({ state: 'counted', top: counterpart, otherCount: 1, uncountableCount: 0 })
    ).toBe('오뚜기축산(이용 중) 투찰 60건 중 41건(68%)을 이 고객과 함께 넣음 · 다른 고객 1곳');
  });

  test('대상이 셀 수 없으면 0건이 아니라 지역을 정하라는 말이고, 상대만 셀 수 없으면 그 고객 수를 덧붙인다', () => {
    expect(sharedSummaryText({ state: 'uncountable' })).toBe('넣을 지역을 정하면 볼 수 있어요');
    expect(
      sharedSummaryText({ state: 'counted', top: null, otherCount: 0, uncountableCount: 2 })
    ).toBe('넣을 지역을 정하지 않은 고객 2곳');
    expect(
      sharedSummaryText({ state: 'counted', top: null, otherCount: 0, uncountableCount: 0 })
    ).toBeNull();
  });

  test('넣을 지역으로 센 쪽은 `넣을 지역 공고`이고, 한쪽이라도 그러면 함께 넣음이 아니라 겹침이며, 상호가 없으면 고객 이름이다', () => {
    const theirsByArea = { ...counterpart, label: null, counterpartBasis: 'areas' as const };
    expect(
      sharedSummaryText({ state: 'counted', top: theirsByArea, otherCount: 0, uncountableCount: 1 })
    ).toBe(
      '고객 5(이용 중)이 넣을 지역의 공고 60건 중 41건(68%)에 이 고객이 넣음 · 넣을 지역을 정하지 않은 고객 1곳'
    );
    // 이 새 고객을 넣을 지역으로 셌으면 상대 투찰 가운데 그 지역과 겹친 수다.
    const ownByArea = { ...counterpart, ownBasis: 'areas' as const };
    expect(
      sharedSummaryText({ state: 'counted', top: ownByArea, otherCount: 0, uncountableCount: 0 })
    ).toBe('오뚜기축산(이용 중) 투찰 60건 중 41건(68%)은 이 고객이 넣을 지역의 공고');
    // 두 쪽 다 넣을 지역이면 상대 지역 공고가 이 고객 지역에도 해당한다고 쓴다.
    const bothByArea = { ...ownByArea, counterpartBasis: 'areas' as const };
    expect(
      sharedSummaryText({ state: 'counted', top: bothByArea, otherCount: 0, uncountableCount: 0 })
    ).toBe(
      '오뚜기축산(이용 중)이 넣을 지역의 공고 60건 중 41건(68%)은 이 고객이 넣을 지역에도 해당함'
    );
    expect(counterpartLine(ownByArea, '이 사업장', 2026)).toMatchObject({
      shared: '겹치는 공고 41건',
      theirShare: '오뚜기축산 투찰 60건 중 41건(68%)',
      ownShare: '이 사업장 넣을 지역 공고 212건 중 41건(19%)',
      last: '최근 겹친 날 12-08',
      byArea: true
    });
  });

  test('고객 화면 한 줄은 상대 쪽 비율을 이 사업장 쪽보다 먼저 쓰고 마지막으로 함께 넣은 날을 붙인다', () => {
    expect(counterpartLine(counterpart, '청솔푸드', 2026)).toEqual({
      name: '오뚜기축산',
      standing: '이용 중',
      shared: '함께 넣은 공고 41건',
      theirShare: '오뚜기축산 투찰 60건 중 41건(68%)',
      ownShare: '청솔푸드 투찰 212건 중 41건(19%)',
      last: '최근 함께 넣은 날 12-08',
      byArea: false
    });
    expect(
      counterpartLine({ ...counterpart, lastSharedOn: '2025-12-30' }, '청솔푸드', 2026).last
    ).toBe('최근 함께 넣은 날 2025-12-30');
  });

  test('셀 수 없는 상대는 고객 이름과 상태로 쓴다', () => {
    expect(
      uncountableText({
        customer: {
          workspaceId: '6',
          name: { kind: 'operator', text: '한빛식자재' },
          standing: 'new'
        },
        registeredBusinessId: '61',
        businessNumber: '9000000049'
      })
    ).toBe('한빛식자재(새 고객)');
  });

  test('반올림이 0이어도 겹침이 있으면 1% 미만이고, 기간은 달 둘을 잇는다', () => {
    expect(percentText(1, 300)).toBe('1% 미만');
    expect(percentText(0, 300)).toBe('0%');
    expect(windowText({ fromMonth: '2026-01', throughMonth: '2026-12' })).toBe('2026-01~2026-12');
  });
});
