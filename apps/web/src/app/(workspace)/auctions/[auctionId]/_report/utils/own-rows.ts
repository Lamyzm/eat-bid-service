/**
 * @module 책임: 보고서의 사업장 표를 단계마다 한 꼴의 글로 만든다. 명단이 나온 공고는 등수와 낙찰과의 차이를, 그 밖의 공고는 넣은 값과 eatbid 값을 싣고, 보일 값이 없는
 * 열은 두지 않는다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatValuePercent } from '@/shared/lib/number-format';

import {
  valuesAfter,
  valuesBefore,
  type EatbidCell,
  type OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import {
  offeredIn,
  receivedOf,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import {
  gapOf,
  gapSigned,
  rateOf,
  ratePercent
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { stageOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/stage';
import { rankedPlace, resultTextOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/standing';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';

export interface OwnSheet {
  readonly heads: readonly string[];
  readonly rows: readonly {
    readonly key: string;
    readonly name: string;
    readonly cells: readonly string[];
  }[];
}

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

const EMPTY = '–';

function eatbidText(cell: EatbidCell): string {
  switch (cell.kind) {
    case 'none':
      return EMPTY;
    case 'not-computed':
      return NO_VALUE_WORD['not-computed'];
    case 'locked':
      return '이용권 없음';
    case 'value':
      return ratePercent(cell.value.rate);
  }
}

/** 보일 값이 하나도 없는 열은 두지 않는다. */
function columnsOf(values: readonly OwnValue[]) {
  return {
    showBid: values.some(({ bid }) => bid !== null),
    showEatbid: values.some(({ eatbid }) => eatbid.kind !== 'none')
  };
}

const bidOrder = ({ bid }: OwnValue) => bid?.rate.at ?? Number.MAX_SAFE_INTEGER;

/** 명단이 나오기 전이거나 유찰된 공고다. 넣은 값이 낮은 사업장부터, 넣지 않은 사업장은 등록 차례로 뒤에 선다. */
function valueRows(values: readonly OwnValue[]): OwnSheet {
  const { showBid, showEatbid } = columnsOf(values);
  return {
    heads: [...(showBid ? ['넣은 값', '금액'] : []), ...(showEatbid ? [RECOMMENDED_NAME] : [])],
    rows: values
      .toSorted((left, right) => bidOrder(left) - bidOrder(right))
      .map(({ businessId, name, bid, eatbid }) => ({
        key: businessId,
        name,
        cells: [
          ...(showBid
            ? bid === null
              ? [EMPTY, EMPTY]
              : [ratePercent(bid.rate), wonText(bid.amount)]
            : []),
          ...(showEatbid ? [eatbidText(eatbid)] : [])
        ]
      }))
  };
}

function orderOf(row: Opened['rows'][number], roster: readonly RosterRow[] | null): number {
  const place = rankedPlace(row, roster);
  if (place !== null) return place;
  return row.bid === null ? Number.MAX_SAFE_INTEGER : Number.MAX_SAFE_INTEGER - 1;
}

/** 명단이 나온 공고다. 등수가 앞선 사업장부터, 넣지 않은 사업장은 등록 차례로 뒤에 선다. */
function placeRows(
  outcome: Opened,
  businesses: readonly OwnBusiness[],
  valuesOf: (businessId: string) => NoticeValues,
  roster: readonly RosterRow[] | null
): OwnSheet {
  // 넣은 사업장은 재생한 추천, 넣지 않은 사업장은 마감 전에 받은 추천이다.
  const offeredTo = (businessId: string) =>
    offeredIn({ ...valuesOf(businessId), received: receivedOf(outcome, businessId) });
  const showOffer = outcome.rows.some(({ businessId }) => offeredTo(businessId) !== null);
  const names = new Map(businesses.map(({ businessId, name }) => [businessId, name]));
  const winning = outcome.outcome.state === 'awarded' ? outcome.outcome.winning : null;
  return {
    heads: ['등수', '넣은 값', '금액', '낙찰과의 차이', ...(showOffer ? [RECOMMENDED_NAME] : [])],
    rows: outcome.rows
      .toSorted((left, right) => orderOf(left, roster) - orderOf(right, roster))
      .flatMap(({ businessId, bid }) => {
        const name = names.get(businessId);
        if (name === undefined) return [];
        const offer = offeredTo(businessId);
        return [
          {
            key: businessId,
            name,
            cells: [
              resultTextOf(outcome, businessId, roster)?.text ?? EMPTY,
              bid === null ? EMPTY : formatValuePercent(bid.rate.value),
              bid === null ? EMPTY : wonText(bid.amount.amount),
              bid === null || winning === null
                ? EMPTY
                : gapSigned(gapOf(rateOf(bid.rate.value), rateOf(winning.rate.value))),
              ...(showOffer ? [offer === null ? EMPTY : ratePercent(offer.rate)] : [])
            ]
          }
        ];
      })
  };
}

/** 유찰된 공고에는 등수가 없어 넣은 값을 싣는다. */
export function ownSheet(
  outcome: MyAuctionOutcomeV1Response,
  businesses: readonly OwnBusiness[],
  valuesOf: (businessId: string) => NoticeValues,
  roster: readonly RosterRow[] | null
): OwnSheet {
  if (outcome.state !== 'opened') return valueRows(valuesBefore(outcome.beforeOpening, businesses));
  return stageOf(outcome) === 'opened'
    ? placeRows(outcome, businesses, valuesOf, roster)
    : valueRows(valuesAfter(outcome, businesses));
}
