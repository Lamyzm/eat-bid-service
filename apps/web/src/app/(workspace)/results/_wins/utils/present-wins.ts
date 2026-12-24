/** @module 책임: `그달 낙찰` 칸의 숫자 — 넣은 공고와 낙찰, 결과 갈래의 막대, 사업장마다의 낙찰 — 를 기간 집계에서 옮긴다. 셈은 서버가 한 것을 그대로 쓴다. */
import type { MyResultFiguresWire, MyResultPeriodsV1Response } from '@eatbid/contracts/api/v1/me';

import type { BusinessNames } from '@/app/(workspace)/results/_utils/board-businesses';
import { othersNote, resultParts, type ResultPart } from '@/app/(workspace)/results/_utils/results';

export interface BusinessWins {
  readonly businessId: string;
  readonly name: string;
  /** 이 사업장이 넣은 공고다. 함께 넣은 공고는 사업장마다 센다. */
  readonly figures: MyResultFiguresWire;
}

export type WinsView =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'counted';
      readonly entered: number;
      readonly won: number;
      readonly parts: readonly ResultPart[];
      /** 낙찰이 많은 곳부터, 같으면 넣은 공고가 많은 곳부터다. 넣은 공고가 없는 사업장은 뺀다. */
      readonly businesses: readonly BusinessWins[];
    };

export function winsView(
  { total, businesses }: MyResultPeriodsV1Response,
  nameOf: BusinessNames
): WinsView {
  const { figures } = total;
  if (figures.entered === 0) return { kind: 'empty' };
  return {
    kind: 'counted',
    entered: figures.entered,
    won: figures.won,
    parts: resultParts(figures),
    businesses: businesses
      .filter((business) => business.total.figures.entered > 0)
      .map((business) => ({
        businessId: business.businessId,
        name: nameOf(business.businessId),
        figures: business.total.figures
      }))
      .toSorted(
        (left, right) =>
          right.figures.won - left.figures.won || right.figures.entered - left.figures.entered
      )
  };
}

/** 사업장별 표를 읽는 데 필요한 말이다. */
export function businessNotes(businesses: readonly BusinessWins[]): readonly string[] {
  const others = othersNote(businesses.map(({ figures }) => figures));
  return [
    ...(businesses.length < 2 ? [] : ['함께 넣은 공고는 사업장마다 따로 셌어요']),
    ...(others === null ? [] : [others])
  ];
}

/** 막대 안에 숫자가 들어가는 몫이다. 이보다 좁으면 숫자를 빼고 범례의 건수가 말한다. */
const NUMBERED_SHARE = 0.07;

export function isNumbered({ share }: ResultPart): boolean {
  return share >= NUMBERED_SHARE;
}
