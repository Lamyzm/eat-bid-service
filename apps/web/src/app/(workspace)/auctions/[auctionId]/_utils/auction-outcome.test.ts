import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { detailAuction, detailRoster, notObservedRoster } from '../__fixtures__/detail';
import { auctionOutcome } from './auction-outcome';

const AFTER = '2026-12-05T00:00:00Z';
const BEFORE = '2026-12-03T00:00:00Z';

describe('공고 결과 판정', () => {
  test('개찰 시각 전이고 장부 줄이 없으면 개찰 전이며 하한선을 내지 않는다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: null,
      roster: notObservedRoster(),
      now: BEFORE
    });
    expect(outcome.phase).toBe('before-open');
    expect(outcome.floor).toBeNull();
    expect(outcome.entries).toBeNull();
  });

  test('개찰 뒤 명단이 아직 없으면 명단 대기다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: null,
      roster: notObservedRoster(),
      now: AFTER
    });
    expect(outcome.phase).toBe('waiting');
  });

  test('장부 줄이 있으면 하한선·낙찰 값은 장부 값이다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: ledgerRow(),
      roster: detailRoster([{ rate: '89.400' }, { rate: '89.600' }], { award: 0 }),
      now: AFTER
    });
    expect(outcome.phase).toBe('awarded');
    expect(outcome.floor).toBe('89.1000');
    expect(outcome.winning).toBe('89.4000');
    expect(outcome.winnerName).toBe('합성 업체 1');
  });

  test('장부가 유찰이면 명단이 있어도 유찰이고 낙찰 값이 없다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: ledgerRow({ outcome: { state: 'failed' } }),
      roster: detailRoster([{ rate: '89.400' }]),
      now: AFTER
    });
    expect(outcome.phase).toBe('failed');
    expect(outcome.winning).toBeNull();
    expect(outcome.winnerName).toBeNull();
  });

  test('장부 없이 낙찰 결정도 관측되지 않았으면 하한 위 최저 줄을 낙찰로 꾸미지 않는다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: null,
      roster: detailRoster([{ rate: '89.400' }, { rate: '89.600' }]),
      now: AFTER
    });
    expect(outcome.phase).toBe('unknown');
    expect(outcome.entries?.map((entry) => entry.state)).toEqual(['above', 'above']);
  });

  test('명단 줄은 예정가격으로 기초금액 대비 %를 만들고, 하한율 아래는 하한미달이다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction({ plannedAmount: '1010000.00' }),
      ledger: null,
      roster: detailRoster([{ rate: '89.000' }, { rate: '89.500' }], { award: 1 }),
      now: AFTER
    });
    expect(outcome.entries?.map((entry) => [entry.rate, entry.state])).toEqual([
      ['89.8900', 'below'],
      ['90.3950', 'won']
    ]);
    expect(outcome.winning).toBe('90.3950');
  });

  test('쓸 수 없는 투찰률과 예정가격 0은 값으로 옮기지 않는다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction({ plannedAmount: '0.00' }),
      ledger: ledgerRow({ outcome: { state: 'awarded', winning: ledgerValue('89.4000') } }),
      roster: detailRoster([{ rate: '-1.000' }, { rate: '89.400' }]),
      now: AFTER
    });
    expect(outcome.entries?.map((entry) => entry.rate)).toEqual([null, null]);
    expect(outcome.entries?.[0]?.state).toBe('unknown');
  });

  test('업체 이름이 관측되지 않은 줄은 이름 없음으로 부른다', () => {
    const outcome = auctionOutcome({
      auction: detailAuction(),
      ledger: null,
      roster: detailRoster([{ rate: '89.400', name: null }], { award: 0 }),
      now: AFTER
    });
    expect(outcome.entries?.[0]?.name).toBe('업체 이름 없음');
  });
});
