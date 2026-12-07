/**
 * @module 책임: 고른 기간의 사업장 칸(이번 기간 낙찰 큰 숫자, 내가 넣은 값과 eatbid 값의 상태별 건수와 분모, 누르면 그 줄만 남기는
 * 주소)을 만든다. 칸의 합은 언제나 분모와 같다 — 상태 다섯이 서로 겹치지 않고 빠짐없이 나누기 때문이다.
 */
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import {
  eatbidStateOf,
  ownStateOf,
  RESULT_STATES,
  type BusinessLedger,
  type ResultState
} from '@/app/(workspace)/today/_utils/ledger-result';
import { buildResultRoute, type ResultRoute, type ResultSearch } from '@/app/(workspace)/today/_utils/result-search';

export interface StateCount {
  readonly state: ResultState;
  readonly count: number;
}

export interface OwnChip extends StateCount {
  readonly href: ResultRoute;
  readonly pressed: boolean;
}

export interface BusinessSummary {
  readonly businessId: string;
  readonly name: string;
  /** 이 기간에 넣은 공고 수다. 내가 넣은 값 칸의 분모다. */
  readonly bid: number;
  readonly won: number;
  readonly own: readonly OwnChip[];
  /** eatbid 값이 있던 공고 수다. eatbid 값 칸의 분모다. */
  readonly valued: number;
  readonly eatbid: readonly StateCount[];
}

export interface SummaryView {
  readonly total: number;
  readonly allHref: ResultRoute;
  readonly filtered: boolean;
  readonly businesses: readonly BusinessSummary[];
  /** 누른 칸이 있으면 그 사업장 이름과 상태다. */
  readonly filter: { readonly name: string; readonly state: ResultState } | null;
}

function countBy(states: readonly (ResultState | null)[]): Map<ResultState, number> {
  const counts = new Map<ResultState, number>();
  for (const state of states) if (state !== null) counts.set(state, (counts.get(state) ?? 0) + 1);
  return counts;
}

/** 낙찰·하한 위·하한미달은 0이어도 늘 두고, 유찰·결과 모름은 두 칸 어느 쪽에라도 있을 때만 둔다. */
function shownStates(
  own: Map<ResultState, number>,
  eatbid: Map<ResultState, number>
): readonly ResultState[] {
  return RESULT_STATES.filter(
    (state) =>
      state === 'won' ||
      state === 'above' ||
      state === 'below' ||
      own.has(state) ||
      eatbid.has(state)
  );
}

function businessSummary(
  business: BusinessLedger,
  rows: readonly AuctionLedgerRowWire[],
  search: ResultSearch
): BusinessSummary {
  const ownStates = rows.map(ownStateOf);
  // eatbid 값 칸은 넣은 공고만 센다. 공고 줄과 성적 띠도 넣지 않은 공고의 eatbid 값은 견주지 않는다.
  const eatbidStates = rows.filter((row) => row.own !== null).map(eatbidStateOf);
  const own = countBy(ownStates);
  const eatbid = countBy(eatbidStates);
  const states = shownStates(own, eatbid);
  return {
    businessId: business.businessId,
    name: business.name,
    bid: ownStates.filter((state) => state !== null).length,
    won: own.get('won') ?? 0,
    own: states.map((state) => {
      const pressed = search.firm === business.businessId && search.state === state;
      return {
        state,
        count: own.get(state) ?? 0,
        pressed,
        href: buildResultRoute(
          pressed
            ? { ...search, firm: null, state: null }
            : { ...search, firm: business.businessId, state }
        )
      };
    }),
    valued: eatbidStates.filter((state) => state !== null).length,
    eatbid: states.map((state) => ({ state, count: eatbid.get(state) ?? 0 }))
  };
}

/** `periodRows`는 사업장마다 고른 기간의 장부 줄이다. 공고 수는 사업장을 겹쳐 세지 않는다. */
export function presentSummary(
  periodRows: readonly BusinessLedger[],
  search: ResultSearch
): SummaryView {
  const auctions = new Set(
    periodRows.flatMap((business) => business.rows.map((row) => row.auctionId))
  );
  const target = periodRows.find((business) => business.businessId === search.firm);
  const filter =
    target !== undefined && search.state !== null
      ? { name: target.name, state: search.state }
      : null;
  return {
    total: auctions.size,
    allHref: buildResultRoute({ ...search, firm: null, state: null }),
    filtered: filter !== null,
    businesses: periodRows.map((business) => businessSummary(business, business.rows, search)),
    filter
  };
}
