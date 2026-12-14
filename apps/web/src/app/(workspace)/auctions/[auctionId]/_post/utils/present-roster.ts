/**
 * @module 책임: 명단 줄(개찰 순위순, 기초금액 대비 %)을 명단 표 표시 모델로 옮긴다 — 하한 위 줄과 접어 두는 하한미달 줄, 내 사업장 표지, 낙찰과
 * 차이, 명단 머리 한 줄. 내 사업장은 원본 업체 id로만 잇는다(AGENTS 2).
 */
import {
  formatCount,
  formatPercentPointDelta,
  formatValuePercent
} from '@/shared/lib/number-format';

import type { RosterEntry } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import { ledgerWonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import { differenceOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import type { BusinessRef } from '@/app/(workspace)/auctions/[auctionId]/_utils/my-businesses';
import type { RosterRowView, RosterView } from './post-view';

const RESULT_TEXT: Record<RosterEntry['state'], string> = {
  won: '낙찰',
  above: '하한 위',
  below: '하한미달',
  unknown: '모름'
};

const MARK = {
  won: 'my-win',
  above: 'above-floor',
  below: 'under-floor',
  unknown: 'result-unknown'
} as const;

export function presentRoster(input: {
  readonly entries: readonly RosterEntry[];
  readonly businesses: readonly BusinessRef[];
  readonly baseAmount: string;
  readonly floor: string | null;
  readonly winning: string | null;
}): RosterView {
  const mine = new Map(
    input.businesses.flatMap((business) =>
      business.supplierPartyId === null ? [] : [[business.supplierPartyId, business] as const]
    )
  );
  const rows = input.entries.map((entry): RosterRowView & { readonly below: boolean } => {
    const business = mine.get(entry.supplierPartyId);
    return {
      key: entry.key,
      rankText: entry.rank === null ? '–' : String(entry.rank),
      // 다른 업체는 eaT 명단의 실명이다. 내 사업장은 계정이 부르는 이름과 표지다 — 다른 계정의 고객 표시는 하지 않는다.
      name: business?.name ?? entry.name,
      mine: business !== undefined,
      mark: business === undefined ? null : MARK[entry.state],
      rateText: entry.rate === null ? '–' : formatValuePercent(entry.rate),
      amountText: entry.rate === null ? '–' : ledgerWonText(input.baseAmount, entry.rate),
      resultText: RESULT_TEXT[entry.state],
      gapText:
        entry.state === 'won' || entry.rate === null || input.winning === null
          ? '–'
          : formatPercentPointDelta(differenceOf(entry.rate, input.winning)),
      below: entry.state === 'below'
    };
  });
  const above = rows.filter((row) => !row.below);
  const below = rows.filter((row) => row.below);
  return {
    above,
    below,
    floorText: input.floor === null ? null : formatValuePercent(input.floor),
    summaryText: `참여 ${formatCount(rows.length, '곳')} · 하한 위 ${formatCount(above.length, '곳')} · 하한미달 ${formatCount(below.length, '곳')}`
  };
}
