/** @module 책임: 이 공고의 날짜에 해를 붙일지 견줄 시각을 돌려준다. 머리 줄과 보고서와 아래 칸이 같은 시각과 견주어야 같은 날짜가 다르게 적히지 않는다. */
'use client';

import { NO_ROUNDS } from '../_utils/round';
import { yearBasis } from '../_utils/rounds-window';
import { useAuctionScope } from './use-auction-scope';
import { useRounds } from './use-rounds';

export function useYearBasis(): string | undefined {
  const { notice, asOf } = useAuctionScope();
  const rounds = useRounds();
  return yearBasis(rounds.kind === 'ready' ? rounds.value : NO_ROUNDS, notice.openedAt, asOf);
}
