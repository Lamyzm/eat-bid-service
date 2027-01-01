/**
 * @module 책임: 방식별 값 응답에서 공고마다 기준 사업장의 `eatbid 추천` 값과, 넣지 않은 공고의 전국 값을 찾는다. 재생으로 낙찰했을지는 서버가 센 것을 그대로 쓴다. 추천이 어느
 * 방식의 값인지는 고객 화면이 말하지 않으므로 여기서 버린다(#1523).
 */
import type { MyAuctionModelValuesV1Response } from '@eatbid/contracts/api/v1/me';

import { cutRateOf, type Rate } from './rate';

const NATIONAL_MODEL = 'national';
export const NATIONAL_NAME = '전국 값';

/** `eatbid 추천`의 값이다. 서버가 원 금액까지 준다. */
export interface PickedValue {
  readonly rate: Rate;
  readonly won: boolean | null;
  readonly amount: string;
}

export interface NoticeValues {
  /** 사업장이 넣지 않았거나 값을 내지 않는 공고는 null이다. */
  readonly picked: PickedValue | null;
  readonly national: Rate | null;
}

export interface EatbidValues {
  readonly of: (auctionId: string) => NoticeValues;
}

const NONE: NoticeValues = { picked: null, national: null };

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
          national: national?.state === 'value' ? cutRateOf(national.rate.value) : null
        }
      ];
    })
  );
  return { of: (auctionId) => rows.get(auctionId) ?? NONE };
}

/** 읽을 값이 없거나 못 읽은 칸이 쓴다. */
export const NO_VALUES: EatbidValues = presentEatbidValues(null, null);
