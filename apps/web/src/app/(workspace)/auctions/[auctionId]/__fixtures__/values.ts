/** 추천과 방식의 값을 함께 쓰는 시험들의 자료다. 업체와 공고 번호는 지어낸 것이다. */
import type {
  MyAuctionModelValuesV1Response,
  SelectableValueMethod
} from '@eatbid/contracts/api/v1/me';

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
  readonly month: string;
  /** 서버가 추천으로 준 값이다. null이면 추천이 없다. */
  readonly replay: string | null;
  readonly won?: boolean;
  readonly models?: Partial<Record<SelectableValueMethod, string>>;
}

const MODELS = ['k2', 'v6', 'b0'] as const;

/** 방식별 값 응답이다. 추천 값(`replay`)은 어느 방식과도 다를 수 있다. */
export function responseOf(notices: readonly NoticeInput[]): MyAuctionModelValuesV1Response {
  return {
    modelIds: [...MODELS, 'national'],
    businesses: [
      {
        businessId: '1',
        rows: notices.map(({ auctionId, month, replay, won = false, models = {} }) => ({
          auctionId,
          openedMonth: month,
          replay:
            replay === null
              ? { state: 'none', reason: 'not-computed' }
              : {
                  state: 'value',
                  value: { rate: { value: replay }, amount: { amount: '885000.00' } },
                  modelId: 'k2',
                  won
                },
          models: MODELS.map((modelId) => {
            const value = models[modelId];
            return value === undefined
              ? { modelId, state: 'none', reason: 'not-computed' }
              : { modelId, state: 'value', rate: { value }, won: false };
          })
        }))
      }
    ]
  } as unknown as MyAuctionModelValuesV1Response;
}

/** @param months 서버가 말한 달마다의 같은 방식이다. @param sole 물은 구간 전체의 같은 방식이다. */
export function valuesOf(
  notices: readonly NoticeInput[],
  months: Readonly<Record<string, SelectableValueMethod | null>>,
  sole: SelectableValueMethod | null = null
): EatbidValues {
  return presentEatbidValues(responseOf(notices), '1', {
    sole,
    months: Object.entries(months).map(([month, method]) => ({ month, method }))
  });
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
