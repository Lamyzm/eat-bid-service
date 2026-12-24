/**
 * @module 책임: 방식별 값 응답에서 공고마다 기준 사업장의 eatbid 값(그 달에 고른 방식의 값)과 방식마다의 값, 넣지 않은 공고의 전국 값을 찾는다. 재생으로 낙찰했을지는
 * 서버가 센 것을 그대로 쓴다.
 */
import type { MyAuctionModelValuesV1Response } from '@eatbid/contracts/api/v1/me';
import { valueModelWords } from '@eatbid/state-words';

import { rateOf, type Rate } from './rate';

export const NATIONAL_MODEL = 'national';
export const NATIONAL_NAME = '전국 값';

export interface ModelValue {
  readonly modelId: string;
  readonly rate: Rate;
  readonly won: boolean | null;
}

/** 고른 방식의 값은 서버가 원 금액까지 준다. 방식별 값에는 금액이 없다. */
export interface PickedValue extends ModelValue {
  readonly amount: string;
}

export interface NoticeValues {
  /** 그 달에 고른 방식의 값이다. 사업장이 넣지 않았거나 값을 내지 않는 공고는 null이다. */
  readonly picked: PickedValue | null;
  readonly models: readonly ModelValue[];
  readonly national: Rate | null;
}

export interface EatbidValues {
  readonly of: (auctionId: string) => NoticeValues;
  /** 응답이 준 방식의 차례다. 전국 값은 뺀다. */
  readonly modelIds: readonly string[];
}

const NONE: NoticeValues = { picked: null, models: [], national: null };

export function presentEatbidValues(
  response: MyAuctionModelValuesV1Response | null,
  businessId: string | null
): EatbidValues {
  const business = response?.businesses.find((entry) => entry.businessId === businessId);
  const rows = new Map(
    (business?.rows ?? []).map((row): [string, NoticeValues] => {
      const models = row.models.flatMap((model) =>
        model.state === 'value'
          ? [
              {
                modelId: model.modelId as string,
                rate: rateOf(model.rate.value),
                won: model.won ?? null
              }
            ]
          : []
      );
      return [
        row.auctionId,
        {
          picked:
            row.replay.state === 'value'
              ? {
                  modelId: row.replay.modelId,
                  rate: rateOf(row.replay.value.rate.value),
                  won: row.replay.won,
                  amount: row.replay.value.amount.amount
                }
              : null,
          models: models.filter((model) => model.modelId !== NATIONAL_MODEL),
          national: models.find((model) => model.modelId === NATIONAL_MODEL)?.rate ?? null
        }
      ];
    })
  );
  return {
    of: (auctionId) => rows.get(auctionId) ?? NONE,
    modelIds: (response?.modelIds ?? []).filter((id) => id !== NATIONAL_MODEL)
  };
}

export function modelNameOf(modelId: string): string {
  return modelId === NATIONAL_MODEL ? NATIONAL_NAME : valueModelWords(modelId).name;
}

/** 읽을 값이 없거나 못 읽은 칸이 쓴다. */
export const NO_VALUES: EatbidValues = presentEatbidValues(null, null);
