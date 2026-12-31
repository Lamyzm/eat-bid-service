/**
 * @module 책임: 보고서의 사업장 표를 단계마다 한 꼴의 글로 만든다. 명단이 나온 공고는 등수와 낙찰과의 차이를, 그 밖의 공고는 넣은 값과 eatbid 값을 싣고, 보일 값이 없는
 * 열은 두지 않는다.
 */
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatPercentPointDelta, formatValuePercent } from '@/shared/lib/number-format';

import {
  valuesAfter,
  valuesBefore,
  type EatbidCell,
  type OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_progress/utils/own-values';
import {
  modelNameOf,
  NATIONAL_MODEL,
  NATIONAL_NAME,
  type NoticeValues
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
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

function eatbidText(cell: EatbidCell, tagged: boolean): string {
  switch (cell.kind) {
    case 'none':
      return EMPTY;
    case 'not-computed':
      return NO_VALUE_WORD['not-computed'];
    case 'locked':
      return '이용권 없음';
    case 'value': {
      const value = formatValuePercent(cell.value.rate.text);
      return tagged && cell.modelId !== null ? `${modelNameOf(cell.modelId)} ${value}` : value;
    }
  }
}

/** 보일 값이 하나도 없는 열은 두지 않는다. */
function columnsOf(values: readonly OwnValue[]) {
  const models = new Set(
    values.flatMap(({ eatbid }) => (eatbid.kind === 'value' ? [eatbid.modelId] : []))
  );
  const [only] = models;
  const single =
    models.size === 1 && only != null && only !== NATIONAL_MODEL ? modelNameOf(only) : null;
  return {
    showBid: values.some(({ bid }) => bid !== null),
    showEatbid: values.some(({ eatbid }) => eatbid.kind !== 'none'),
    /** 사업장마다 방식이 다르면 머리는 `eatbid 값`이고 줄마다 방식을 적는다. */
    eatbidHead: single === null ? 'eatbid 값' : `eatbid ${single}`,
    tagged: single === null
  };
}

const bidOrder = ({ bid }: OwnValue) => bid?.rate.at ?? Number.MAX_SAFE_INTEGER;

/** 명단이 나오기 전이거나 유찰된 공고다. 넣은 값이 낮은 사업장부터, 넣지 않은 사업장은 등록 차례로 뒤에 선다. */
function valueRows(values: readonly OwnValue[]): OwnSheet {
  const { showBid, showEatbid, eatbidHead, tagged } = columnsOf(values);
  return {
    heads: [...(showBid ? ['넣은 값', '금액'] : []), ...(showEatbid ? [eatbidHead] : [])],
    rows: values
      .toSorted((left, right) => bidOrder(left) - bidOrder(right))
      .map(({ businessId, name, bid, eatbid }) => ({
        key: businessId,
        name,
        cells: [
          ...(showBid
            ? bid === null
              ? [EMPTY, EMPTY]
              : [formatValuePercent(bid.rate.text), wonText(bid.amount)]
            : []),
          ...(showEatbid ? [eatbidText(eatbid, tagged)] : [])
        ]
      }))
  };
}

/** 추천은 나눈 값일 수 있어 방식의 이름으로 부르지 않는다. */
function replayText({ picked, national }: NoticeValues): string {
  if (picked !== null) return formatValuePercent(picked.rate.text);
  return national === null ? EMPTY : `${NATIONAL_NAME} ${formatValuePercent(national.text)}`;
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
  const recommended = outcome.rows.some(({ businessId }) => valuesOf(businessId).picked !== null);
  const names = new Map(businesses.map(({ businessId, name }) => [businessId, name]));
  return {
    heads: [
      '등수',
      '넣은 값',
      '금액',
      '낙찰과의 차이',
      recommended ? RECOMMENDED_NAME : 'eatbid 값'
    ],
    rows: outcome.rows
      .toSorted((left, right) => orderOf(left, roster) - orderOf(right, roster))
      .flatMap(({ businessId, bid, gapPp }) => {
        const name = names.get(businessId);
        if (name === undefined) return [];
        return [
          {
            key: businessId,
            name,
            cells: [
              resultTextOf(outcome, businessId, roster)?.text ?? EMPTY,
              bid === null ? EMPTY : formatValuePercent(bid.rate.value),
              bid === null ? EMPTY : wonText(bid.amount.amount),
              gapPp === null ? EMPTY : formatPercentPointDelta(gapPp.value),
              replayText(valuesOf(businessId))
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
