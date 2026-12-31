/** @module 책임: 명단 표의 줄을 만든다. 넣은 업체 사이에 eatbid 값 한 줄을 값의 자리에 끼우고, 낙찰값과의 차이를 줄마다 붙인다. */
import type { SelectableValueMethod } from '@eatbid/contracts/api/v1/me';

import { formatPercentPointDelta, groupDigits } from '@/shared/lib/number-format';

import { gapOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import type { Reference } from './spots';

export type LineKind = 'won' | 'mine' | 'eatbid' | 'national' | 'other';

export interface RosterLine {
  readonly key: string;
  readonly kind: LineKind;
  /** 등수 칸의 글이다. eatbid 값 줄은 명단에 없는 값이라 비운다. */
  readonly place: string;
  readonly won: boolean;
  readonly name: string;
  /** `eatbid 추천`과 같은 방식이다. 이름 뒤에 작게 선다. */
  readonly method: SelectableValueMethod | null;
  /** 업체 상세로 갈 번호다. */
  readonly party: string | null;
  /** 내 사업장이면 그 번호다. 줄을 누르면 화면의 기준 사업장도 바뀐다. */
  readonly businessId: string | null;
  readonly rate: Rate;
  readonly amount: string | null;
  /** 낙찰값과의 차이다. 낙찰 줄과 낙찰이 없는 명단은 null이다. */
  readonly gap: string | null;
}

function placeOf(row: RosterRow): string {
  if (row.won) return '낙찰';
  if (row.low) return '하한미달';
  return row.place === null ? '' : groupDigits(row.place);
}

function kindOf(row: RosterRow): LineKind {
  if (row.businessId !== null) return 'mine';
  return row.won ? 'won' : 'other';
}

export function rosterLines(
  rows: readonly RosterRow[],
  reference: Reference | null
): readonly RosterLine[] {
  const won = rows.find((row) => row.won)?.rate ?? null;
  const gap = (rate: Rate) =>
    won === null ? null : formatPercentPointDelta(gapOf(rate, won).text);
  const lines = rows.map(
    (row): RosterLine => ({
      key: row.key,
      kind: kindOf(row),
      place: placeOf(row),
      won: row.won,
      name: row.name,
      method: null,
      party: row.party,
      businessId: row.businessId,
      rate: row.rate,
      amount: row.amount,
      gap: row.won ? null : gap(row.rate)
    })
  );
  if (reference === null) return lines;
  const index = rows.findIndex(({ rate }) => rate.at > reference.rate.at);
  return lines.toSpliced(index === -1 ? lines.length : index, 0, {
    key: 'eatbid',
    kind: reference.source,
    place: '',
    won: false,
    name: reference.name,
    method: reference.method,
    party: null,
    businessId: null,
    rate: reference.rate,
    amount: reference.amount,
    gap: gap(reference.rate)
  });
}
