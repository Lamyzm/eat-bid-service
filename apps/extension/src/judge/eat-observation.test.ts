import { describe, expect, test } from 'bun:test';
import { recordBusinessEatObservationCommandSchema } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import type { EatPageReading } from './eat-page';
import { eatObservationOrder } from './eat-observation';
import type { PanelFacts } from './panel-facts';

const READING: EatPageReading = {
  screen: 'bid',
  bidNo: 'E261202-706533-0',
  firm: { businessNumber: '9000000016', name: '해들푸드' },
  ability: { able: true },
  amount: null,
  submission: { kind: 'none' },
};
const FACTS: PanelFacts = {
  reading: READING,
  session: { kind: 'signed-in', account: null },
  match: { kind: 'matched', businessId: '41', label: '해들푸드', businesses: [{ businessId: '41', label: '해들푸드' }] },
  now: Temporal.ZonedDateTime.from('2026-12-11T10:00:00+09:00[Asia/Seoul]'),
};

describe('남길 eaT 관측', () => {
  test('맞춘 등록 사업장에 공고번호·판정·넣은 금액만 싣고 계약 schema를 통과한다', () => {
    const order = eatObservationOrder({ ...FACTS, reading: { ...READING, submission: { kind: 'submitted', won: '3532994' } } });
    expect(order?.businessId).toBe('41');
    expect(order?.observation).toEqual({
      bidNo: 'E261202-706533-0',
      ability: { able: true },
      submittedAmount: { amount: '3532994.00', currency: 'KRW' },
    });
    expect(recordBusinessEatObservationCommandSchema.safeParse(order?.observation).success).toBe(true);
    // 사업자번호·업체 이름은 싣지 않는다.
    expect(JSON.stringify(order)).not.toContain('9000000016');
    expect(JSON.stringify(order)).not.toContain('해들푸드');
  });

  test('안 넣었으면 금액이 null이고 못 넣는다는 판정은 사유와 함께 싣는다', () => {
    const order = eatObservationOrder({
      ...FACTS,
      reading: { ...READING, ability: { able: false, reason: '입찰 참여 대상이 아닙니다.' } },
    });
    expect(order?.observation).toEqual({
      bidNo: 'E261202-706533-0',
      ability: { able: false, reason: '입찰 참여 대상이 아닙니다.' },
      submittedAmount: null,
    });
  });

  test('등록을 못 맞췄거나 공고번호·판정·넣은 금액 중 하나라도 못 읽었으면 남기지 않는다', () => {
    expect(eatObservationOrder({ ...FACTS, match: { kind: 'unregistered' } })).toBeNull();
    expect(eatObservationOrder({ ...FACTS, match: undefined })).toBeNull();
    expect(eatObservationOrder({ ...FACTS, reading: null })).toBeNull();
    expect(eatObservationOrder({ ...FACTS, reading: { ...READING, bidNo: null } })).toBeNull();
    expect(eatObservationOrder({ ...FACTS, reading: { ...READING, ability: null } })).toBeNull();
    expect(eatObservationOrder({ ...FACTS, reading: { ...READING, submission: null } })).toBeNull();
  });

  test('같은 관측은 같은 열쇠이고 금액이 생기면 다른 열쇠다', () => {
    const before = eatObservationOrder(FACTS);
    const again = eatObservationOrder({ ...FACTS, reading: { ...READING, amount: { baseAmount: '3960000', field: null } } });
    const after = eatObservationOrder({ ...FACTS, reading: { ...READING, submission: { kind: 'submitted', won: '3532994' } } });
    expect(again?.key).toBe(before?.key);
    expect(after?.key).not.toBe(before?.key);
  });
});
