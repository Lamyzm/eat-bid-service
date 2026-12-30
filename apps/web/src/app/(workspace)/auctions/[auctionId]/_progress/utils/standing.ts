/** @module 책임: 접힌 첫 칸에 고른 사업장의 값을 크게 세울지 정하고, 세울 값의 이름·글·금액을 짓는다. 시간의 크기와 아래 목록도 이 답을 따른다. */
import { NO_VALUE_WORD } from '@/entities/auction-ledger/utils/result-words';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { formatValuePercent } from '@/shared/lib/number-format';

import {
  NATIONAL_MODEL,
  NATIONAL_NAME
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { EatbidCell, OwnValue } from './own-values';

/** 어느 사업장에도 값을 내지 않는 공고(하한율 88%)는 null이다. 세울 값이 없어 시간이 칸의 주인공으로 남는다. */
export function standingValueOf(
  values: readonly OwnValue[],
  businessId: string | null
): OwnValue | null {
  if (values.every(({ eatbid }) => eatbid.kind === 'none')) return null;
  return values.find((value) => value.businessId === businessId) ?? null;
}

export interface Offer {
  readonly name: string;
  readonly text: string;
  readonly amount: string | null;
}

export function offerOf(cell: EatbidCell): Offer {
  switch (cell.kind) {
    case 'value':
      return {
        name: cell.modelId === NATIONAL_MODEL ? NATIONAL_NAME : RECOMMENDED_NAME,
        text: formatValuePercent(cell.value.rate.text),
        amount: cell.value.amount
      };
    case 'locked':
      return { name: RECOMMENDED_NAME, text: NO_VALUE_WORD['outside-pass'], amount: null };
    case 'not-computed':
      return { name: RECOMMENDED_NAME, text: NO_VALUE_WORD['not-computed'], amount: null };
    case 'none':
      return { name: RECOMMENDED_NAME, text: NO_VALUE_WORD['not-offered'], amount: null };
  }
}
