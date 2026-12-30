/**
 * @module 책임: 방식별 값 응답에서 공고마다 기준 사업장의 `eatbid 추천` 값과 방식마다의 값, 넣지 않은 공고의 전국 값을 찾고, 추천이 어느 방식과 같은지를 붙인다. 재생으로
 * 낙찰했을지는 서버가 센 것을 그대로 쓴다.
 */
import type {
  MyAuctionModelValuesV1Response,
  SelectableValueMethod
} from '@eatbid/contracts/api/v1/me';
import { valueModelWords } from '@eatbid/state-words';

import {
  monthSource,
  SOURCE_NAME,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';

import { rateOf, type Rate } from './rate';

export const NATIONAL_MODEL = 'national';
export const NATIONAL_NAME = '전국 값';
export const RECOMMENDED_NAME = 'eatbid 추천';

export interface ModelValue {
  readonly modelId: string;
  readonly rate: Rate;
  readonly won: boolean | null;
}

/** `eatbid 추천`의 값이다. 서버가 원 금액까지 준다. */
export interface PickedValue {
  readonly rate: Rate;
  readonly won: boolean | null;
  readonly amount: string;
  /** 개찰한 달(`2026-12`)이다. */
  readonly month: string | null;
  /** 서버가 이 달의 추천과 같은 값이라고 말한 방식이다. 나눈 값처럼 같은 방식이 없으면 null이다. 숫자가 같다는 것으로 채우지 않는다(#1510). */
  readonly same: SelectableValueMethod | null;
}

export interface NoticeValues {
  /** 사업장이 넣지 않았거나 값을 내지 않는 공고는 null이다. */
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
/** 어느 방식과 같은지 모른다. 이때는 어느 것도 합치지 않는다. */
export const UNKNOWN_SOURCE: SelectedSource = { sole: null, months: [] };

export function presentEatbidValues(
  response: MyAuctionModelValuesV1Response | null,
  businessId: string | null,
  source: SelectedSource = UNKNOWN_SOURCE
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
                  rate: rateOf(row.replay.value.rate.value),
                  won: row.replay.won,
                  amount: row.replay.value.amount.amount,
                  month: row.openedMonth,
                  same: row.openedMonth === null ? null : monthSource(source, row.openedMonth)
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

/** 보이는 공고들의 추천이 어느 방식과 같은가다. 한 건이라도 다르거나 모르면 합치지 않는다. */
export function sourceAmong(
  values: EatbidValues,
  rounds: readonly { readonly auctionId: string }[]
): SelectedSource {
  const picked = rounds.flatMap(({ auctionId }) => values.of(auctionId).picked ?? []);
  const first = picked[0]?.same ?? null;
  const months = new Map(
    picked.flatMap(({ month, same }) => (month === null ? [] : [[month, same]]))
  );
  return {
    sole: picked.every(({ same }) => same === first) ? first : null,
    months: [...months]
      .toSorted(([left], [right]) => left.localeCompare(right))
      .map(([month, method]) => ({ month, method }))
  };
}

/** 글만 쓰는 자리의 추천 이름이다(`eatbid 추천 K2`). 눈으로 읽는 자리는 `MergedName`이 방식을 작게 그린다. */
export function recommendedNameOf(same: SelectableValueMethod | null): string {
  return same === null ? RECOMMENDED_NAME : `${RECOMMENDED_NAME} ${SOURCE_NAME[same]}`;
}

export function modelNameOf(modelId: string): string {
  return modelId === NATIONAL_MODEL ? NATIONAL_NAME : valueModelWords(modelId).name;
}

/** 읽을 값이 없거나 못 읽은 칸이 쓴다. */
export const NO_VALUES: EatbidValues = presentEatbidValues(null, null);
