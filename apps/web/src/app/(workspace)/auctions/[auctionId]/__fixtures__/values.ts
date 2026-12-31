/** `eatbid 추천`의 값을 함께 쓰는 시험들의 자료다. 업체와 공고 번호는 지어낸 것이다. */
import type { MyAuctionModelValuesV1Response } from '@eatbid/contracts/api/v1/me';

import { presentEatbidValues, type EatbidValues } from '../_utils/eatbid-value';
import type { OwnBusiness } from '../_utils/names';
import { rateOf } from '../_utils/rate';
import type { Round } from '../_utils/round';

export const STANDING = {
  businessId: '1',
  name: '가나푸드',
  supplierPartyId: '91'
} as unknown as OwnBusiness;

interface NoticeInput {
  readonly auctionId: string;
  /** 서버가 추천으로 준 값이다. null이면 추천이 없다. */
  readonly replay: string | null;
  readonly won?: boolean;
  /** 넣지 않은 공고에만 있는 전국 값이다. */
  readonly national?: string;
}

/** 서버는 방식마다의 값도 함께 준다. 화면은 그 값을 쓰지 않는다. */
const MODELS = { k2: '88.111', v6: '88.222', b0: '88.333' } as const;

function responseOf(notices: readonly NoticeInput[]): MyAuctionModelValuesV1Response {
  return {
    modelIds: [...Object.keys(MODELS), 'national'],
    businesses: [
      {
        businessId: '1',
        rows: notices.map(({ auctionId, replay, won = false, national }) => ({
          auctionId,
          openedMonth: '2026-12',
          replay:
            replay === null
              ? { state: 'none', reason: 'not-computed' }
              : {
                  state: 'value',
                  value: { rate: { value: replay }, amount: { amount: '885000.00' } },
                  modelId: 'k2',
                  won
                },
          models: Object.entries({
            ...MODELS,
            ...(national === undefined ? {} : { national })
          }).map(([modelId, value]) => ({ modelId, state: 'value', rate: { value }, won: false }))
        }))
      }
    ]
  } as unknown as MyAuctionModelValuesV1Response;
}

export function valuesOf(notices: readonly NoticeInput[]): EatbidValues {
  return presentEatbidValues(responseOf(notices), '1');
}

export function roundOf(
  auctionId: string,
  openedAt: string,
  points: Record<string, string> = {}
): Round {
  return {
    auctionId,
    openedAt,
    cohort: '육류|90',
    floorRate: '90',
    floor: rateOf('88.000'),
    win: { party: '70', name: '다라유통', rate: rateOf('88.500') },
    bidderCount: 12,
    points: Object.entries({ 70: '88.500', ...points }).map(([party, rate]) => ({
      party,
      rate: rateOf(rate)
    }))
  } as unknown as Round;
}
