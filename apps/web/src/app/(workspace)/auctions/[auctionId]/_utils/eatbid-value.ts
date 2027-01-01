/**
 * @module 책임: 방식별 값 응답에서 공고마다 기준 사업장의 `eatbid 추천` 값과, 넣지 않은 공고의 전국 값을 찾고, 이 공고에는 마감 전에 받은 추천을 얹는다. 재생으로 낙찰했을지는
 * 서버가 센 것을 그대로 쓴다. 추천이 어느 방식의 값인지는 고객 화면이 말하지 않으므로 여기서 버린다(#1523).
 */
import type {
  MyAuctionModelValuesV1Response,
  MyAuctionOutcomeV1Response
} from '@eatbid/contracts/api/v1/me';

import { cutRateOf, type Rate } from './rate';

const NATIONAL_MODEL = 'national';
export const NATIONAL_NAME = '전국 값';

/** 사업장이 받은 추천이다. 서버가 원 금액까지 준다. */
export interface OfferedValue {
  readonly rate: Rate;
  readonly amount: string;
}

/** 넣은 공고를 재생한 추천이다. 그 값이면 낙찰했을지도 안다. */
export interface PickedValue extends OfferedValue {
  readonly won: boolean | null;
}

export interface NoticeValues {
  /** 사업장이 넣지 않았거나 값을 내지 않는 공고는 null이다. */
  readonly picked: PickedValue | null;
  /** 넣지 않은 이 공고에서 마감 전에 받은 추천이다. 넣지 않은 공고는 낙찰 건수에 들지 않으므로 세는 쪽은 `picked`만 본다. */
  readonly received: OfferedValue | null;
  readonly national: Rate | null;
}

export interface EatbidValues {
  readonly of: (auctionId: string) => NoticeValues;
}

const NONE: NoticeValues = { picked: null, received: null, national: null };

export function presentEatbidValues(
  response: MyAuctionModelValuesV1Response | null,
  businessId: string | null
): EatbidValues {
  const business = response?.businesses.find((entry) => entry.businessId === businessId);
  const rows = new Map(
    (business?.rows ?? []).map((row): [string, NoticeValues] => {
      const national = row.models.find((model) => model.modelId === NATIONAL_MODEL);
      return [
        row.auctionId,
        {
          picked:
            row.replay.state === 'value'
              ? {
                  rate: cutRateOf(row.replay.value.rate.value),
                  won: row.replay.won,
                  amount: row.replay.value.amount.amount
                }
              : null,
          received: null,
          national: national?.state === 'value' ? cutRateOf(national.rate.value) : null
        }
      ];
    })
  );
  return { of: (auctionId) => rows.get(auctionId) ?? NONE };
}

/** 읽을 값이 없거나 못 읽은 칸이 쓴다. */
export const NO_VALUES: EatbidValues = presentEatbidValues(null, null);

/** 그림과 명단에 `eatbid 추천`으로 설 값이다. */
export function offeredIn({ picked, received }: NoticeValues): OfferedValue | null {
  return picked ?? received;
}

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

/** 이 공고에 넣지 않은 사업장이 마감 전에 받은 추천이다. 넣은 사업장의 추천은 재생한 값이 말한다. */
export function receivedOf(outcome: Opened, businessId: string | null): OfferedValue | null {
  const row = outcome.rows.find((entry) => entry.businessId === businessId);
  if (row?.result !== 'not-bid' || row.shownValue.state !== 'value') return null;
  const { rate, amount } = row.shownValue.value;
  return { rate: cutRateOf(rate.value), amount: amount.amount };
}

/** 이 공고에서 보일 값이 있는 사업장이다. 넣었거나, 넣지 않았어도 마감 전에 추천을 받았다. */
export function hasOwnValue({ bid, shownValue }: Opened['rows'][number]): boolean {
  return bid !== null || shownValue.state === 'value';
}

/** 이 공고에는 사업장이 실제로 받은 추천만 선다. 받은 값이 없어도 보인 적 없는 전국 값으로 채우지 않는다. */
export function withReceived(
  values: EatbidValues,
  auctionId: string,
  received: OfferedValue | null
): EatbidValues {
  const notice: NoticeValues = { ...values.of(auctionId), received, national: null };
  return { of: (id) => (id === auctionId ? notice : values.of(id)) };
}
