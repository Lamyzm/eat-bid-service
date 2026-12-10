import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '../__fixtures__/ledger';
import { scoreLedger } from './ledger-score';

const months = new Set(['2026-09', '2026-10', '2026-11']);
const outsidePass = { state: 'none' as const, reason: 'outside-pass' as const };
const notComputed = { state: 'none' as const, reason: 'not-computed' as const };
const at = (month: string, day = '10') => ({
  openedMonth: month,
  openedAt: `${month}-${day}T02:00:00Z`
});
const mineWon = { value: ledgerValue('89.4000'), belowFloor: false, won: true };

describe('석 달 성적 세기(scoreLedger)', () => {
  test('기간 안에 eatbid 값이 하나도 없으면 내 값은 넣어서 낙찰로 끝난 공고 전체로 센다', () => {
    const rows = [
      ledgerRow({ auctionId: 'a', ...at('2026-09'), eatbid: outsidePass, own: mineWon }),
      ledgerRow({ auctionId: 'b', ...at('2026-10'), eatbid: outsidePass }),
      ledgerRow({ auctionId: 'c', ...at('2026-11'), eatbid: outsidePass, own: mineWon }),
      ledgerRow({
        auctionId: 'd',
        ...at('2026-11', '11'),
        eatbid: outsidePass,
        outcome: { state: 'failed' }
      }),
      ledgerRow({
        auctionId: 'e',
        ...at('2026-11', '12'),
        eatbid: outsidePass,
        outcome: { state: 'undetermined' }
      }),
      // 넣지 않은 공고와 기간 밖 공고는 세지 않는다.
      ledgerRow({ auctionId: 'f', ...at('2026-11', '13'), eatbid: outsidePass, own: null }),
      ledgerRow({ auctionId: 'g', ...at('2026-12'), own: mineWon })
    ];
    expect(scoreLedger(rows, months)).toEqual({
      compared: 3,
      mine: 2,
      ours: 0,
      failedExcluded: 1,
      unknownExcluded: 1,
      noValue: 'outside-pass'
    });
  });

  test('값이 없던 까닭에 이용권이 있던 공고가 섞이면 계산 전이다', () => {
    const rows = [
      ledgerRow({ auctionId: 'a', ...at('2026-10'), eatbid: outsidePass }),
      ledgerRow({ auctionId: 'b', ...at('2026-11'), eatbid: notComputed, own: mineWon })
    ];
    expect(scoreLedger(rows, months)).toMatchObject({
      compared: 2,
      mine: 1,
      ours: 0,
      noValue: 'not-computed'
    });
  });

  test('값이 한 달이라도 있으면 값이 있던 공고끼리 견주는 규칙을 그대로 쓴다', () => {
    const rows = [
      ledgerRow({ auctionId: 'a', ...at('2026-09'), eatbid: outsidePass, own: mineWon }),
      ledgerRow({ auctionId: 'b', ...at('2026-11') }),
      ledgerRow({ auctionId: 'c', ...at('2026-11', '11'), own: mineWon })
    ];
    expect(scoreLedger(rows, months)).toEqual({
      compared: 2,
      mine: 1,
      // 표본의 eatbid 값 89.300은 낙찰 89.400보다 낮아 b·c 둘 다 딴 자리다. 이용권 전 a는 세지 않는다.
      ours: 2,
      failedExcluded: 0,
      unknownExcluded: 0,
      noValue: null
    });
  });

  test('넣은 공고가 없으면 까닭 없이 0건이다', () => {
    const rows = [ledgerRow({ auctionId: 'a', ...at('2026-10'), eatbid: outsidePass, own: null })];
    expect(scoreLedger(rows, months)).toMatchObject({ compared: 0, mine: 0, noValue: null });
  });
});
