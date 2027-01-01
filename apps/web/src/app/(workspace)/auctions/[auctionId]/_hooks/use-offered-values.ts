/**
 * @module 책임: 읽은 eatbid 값에 기준 사업장이 이 공고에서 마감 전에 받은 추천을 얹어, 그림과 명단이 보일 값을 돌려준다. 받은 추천은 공고의 결과에 들어 있어 방식별 값을 못 읽어도
 * 선다. 낙찰 건수를 세는 칸은 얹기 전의 값을 쓴다.
 */
'use client';

import { useMemo } from 'react';

import { NO_VALUES, receivedOf, withReceived, type EatbidValues } from '../_utils/eatbid-value';
import type { ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';
import { useStanding } from './use-standing';

export function useOfferedValues(read: ReadState<EatbidValues>): EatbidValues {
  const { notice } = useAuctionScope();
  const outcome = useOutcome();
  const businessId = useStanding().standing?.businessId ?? null;
  const values = read.kind === 'ready' ? read.value : NO_VALUES;
  const opened =
    outcome.kind === 'ready' && outcome.value.state === 'opened' ? outcome.value : null;
  return useMemo(() => {
    const received = opened === null ? null : receivedOf(opened, businessId);
    return withReceived(values, notice.auctionId, received);
  }, [values, opened, notice.auctionId, businessId]);
}
