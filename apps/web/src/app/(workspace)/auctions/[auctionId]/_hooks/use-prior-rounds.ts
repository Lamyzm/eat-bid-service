/**
 * @module 책임: 이 학교의 지난 회차 가운데 이 공고보다 먼저 개찰한 것만 돌려준다. 명단이 나온 공고의 회차에는 이 공고와 그 뒤의 공고도 들어 있어, `직전 낙찰`처럼
 * 앞선 공고만 말하는 자리에서 쓴다.
 */
'use client';

import { useMemo } from 'react';

import type { ReadState } from '../_utils/read-state';
import { roundsBefore, type Round } from '../_utils/round';
import { useAuctionScope } from './use-auction-scope';
import { useRounds } from './use-rounds';

export function usePriorRounds(): ReadState<readonly Round[]> {
  const { openedAt } = useAuctionScope().notice;
  const read = useRounds();
  const found = read.kind === 'ready' ? read.value : null;
  const prior = useMemo(
    () => (found === null ? null : roundsBefore(found, openedAt)),
    [found, openedAt]
  );
  return read.kind === 'ready' && prior !== null ? { ...read, value: prior } : read;
}
