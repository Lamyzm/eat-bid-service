import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { awardSummary, pastAwards, type AwardBase, type PastAwards } from './past-awards';
import type { PanelNoticeFact } from './server-facts';

const TODAY = Temporal.PlainDate.from('2026-12-31');
const row = (openedAt: string, winnerName: string | null, rate: string, wonBusinessId?: string | null) =>
  ({ auctionId: '1', openedAt, winnerName, value: { rate: { value: rate, unit: 'percentage-points' }, amount: { amount: '1.00', currency: 'KRW' } }, wonBusinessId });
const answered = (rows: object[] | null) =>
  ({ kind: 'answered', response: { state: 'open', pastAwards: rows === null ? null : { rows } } }) as unknown as PanelNoticeFact;
const FIVE = [
  row('2026-11-24T02:00:00Z', '참빛축산', '90.876'), row('2026-10-27T02:00:00Z', '다온미트', '90.312'), row('2026-09-22T02:00:00Z', null, '90.122'),
  row('2026-08-27T02:00:00Z', '푸른들유통', '89.761'), row('2026-07-14T02:00:00Z', '가나푸드', '89.5129', '41'),
];
const BASE: AwardBase = { label: '추천', percent: '89.804' };
const rows = (past: PastAwards | null) => {
  if (past?.state !== 'rows') throw new Error('지난 낙찰 줄이 없다');
  return past;
};

describe('이 학교 지난 낙찰', () => {
  test('다섯 건을 모두 싣고 건마다 추천에서 떨어진 만큼과 내 사업장의 낙찰을 낸다', () => {
    const past = rows(pastAwards(answered(FIVE), TODAY, BASE));
    expect(past.rows[0]).toEqual({ when: '11월', winner: '참빛축산', mine: false, percent: '90.876', gap: { side: 'above', points: '1.072' } });
    expect(past.rows[2]).toMatchObject({ when: '9월', winner: '업체 이름 모름' });
    // 셋째 자리에서 버린다. 보이는 두 값을 빼면 같은 숫자다.
    expect(past.rows[4]).toEqual({ when: '7월', winner: '가나푸드', mine: true, percent: '89.512', gap: { side: 'below', points: '0.292' } });
    expect(awardSummary(past)).toBe('추천보다 높음 3번, 낮음 2번');
  });

  test('견줄 값이 없으면 차이를 비우고, 한쪽에만 있으면 그쪽만 말한다', () => {
    const bare = rows(pastAwards(answered(FIVE), TODAY, null));
    expect(bare.rows[0]?.gap).toBeNull();
    expect(awardSummary(bare)).toBeNull();
    expect(awardSummary(rows(pastAwards(answered(FIVE), TODAY, { label: '넣은 값', percent: '88.000' })))).toBe('넣은 값보다 높음 5번');
    expect(awardSummary(rows(pastAwards(answered([FIVE[0] as object]), TODAY, { label: '추천', percent: '90.876' })))).toBe('모두 추천과 같음');
  });

  test('같은 달에 두 건이면 날짜로 쓰고 열두 달이 넘은 것은 연도를 붙인다', () => {
    const when = (list: object[]) => rows(pastAwards(answered(list), TODAY, null)).rows.map((line) => line.when);
    expect(when([row('2026-11-24T02:00:00Z', null, '90.1'), row('2026-11-03T02:00:00Z', null, '90.2')])).toEqual(['11-24', '11-03']);
    expect(when([row('2026-01-20T02:00:00Z', null, '90.1'), row('2025-12-20T02:00:00Z', null, '90.2')])).toEqual(['1월', '’25.12']);
  });

  test('묻는 중, 낙찰 없음, 모름을 가른다', () => {
    expect(pastAwards(undefined, TODAY, BASE)).toEqual({ state: 'pending' });
    expect(pastAwards(answered([]), TODAY, BASE)).toEqual({ state: 'none' });
    expect(pastAwards(answered(null), TODAY, BASE)).toBeNull();
    expect(pastAwards({ kind: 'unsupported' }, TODAY, BASE)).toBeNull();
    expect(pastAwards({ kind: 'unavailable', referenceId: null }, TODAY, BASE)).toBeNull();
  });
});
