/**
 * @module 책임: 지난 공고 장부 줄의 eatbid 값을 이용권과 상관없이 보이게 옮긴다(12-14·12-19 사장님 결정, #1150). 이용권 밖 달 줄은 그 달이
 * 오기 전에 미리 계산해 둔 이용권 전 값(`beforePass`, ADR 0076·#394)을 eatbid 값으로 쓰고, 그 값도 없으면 `계산 전` 갈래로 둔다 —
 * `이용권 없음`은 앞으로 넣을 공고의 값 칸에만 붙는다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

export function withPastValue<Row extends Pick<AuctionLedgerRowWire, 'eatbid' | 'beforePass'>>(
  row: Row
): Row {
  if (row.eatbid.state !== 'none' || row.eatbid.reason !== 'outside-pass') return row;
  const prior = row.beforePass ?? null;
  return {
    ...row,
    eatbid:
      prior === null
        ? { state: 'none', reason: 'not-computed' }
        : { state: 'value', value: prior.value, modelVersion: prior.modelVersion },
    beforePass: null
  };
}
