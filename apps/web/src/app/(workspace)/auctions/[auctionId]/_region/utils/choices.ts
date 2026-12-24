/** @module 책임: 선택지가 적은 조건(하한율, 참여 업체 수, 기초금액)의 선택지와 고른 값을 한 꼴로 준다. 넓은 화면의 단추 줄과 좁은 화면의 판이 같은 것을 고른다. */
import { AMOUNT_RANGES, BIDDER_RANGES, floorRatesOf, type RegionCondition } from './condition';

export type ChoiceKey = 'floorRate' | 'bidders' | 'amount';

export interface Choices {
  readonly options: readonly { readonly value: string; readonly text: string }[];
  readonly value: string;
  /** 고른 글을 조건의 바뀐 부분으로 옮긴다. */
  readonly pick: (value: string) => Partial<RegionCondition>;
}

export function choicesOf(
  key: ChoiceKey,
  condition: RegionCondition,
  first: RegionCondition
): Choices {
  switch (key) {
    case 'floorRate':
      return {
        options: floorRatesOf(first.floorRate),
        value: condition.floorRate,
        pick: (floorRate) => ({ floorRate })
      };
    case 'bidders':
      return {
        options: BIDDER_RANGES,
        value: condition.bidders,
        pick: (value) => ({
          bidders: BIDDER_RANGES.find((range) => range.value === value)?.value ?? 'all'
        })
      };
    case 'amount':
      return {
        options: AMOUNT_RANGES,
        value: condition.amount,
        pick: (value) => ({
          amount: AMOUNT_RANGES.find((range) => range.value === value)?.value ?? 'all'
        })
      };
  }
}
