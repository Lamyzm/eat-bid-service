/** @module 책임: 접힌 명단 칸에 설 사업장마다의 결과 — 넣은 값과 등수 — 를 읽은 결과와 명단에서 뽑는다. 둘 가운데 하나라도 없으면 빈 목록이다. */
'use client';

import { useMemo } from 'react';

import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useRoster } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-roster';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { BusinessCell } from '@/app/(workspace)/auctions/[auctionId]/_utils/business-cells';
import { resultCells } from '../utils/result-cells';

export function useResultCells(): readonly BusinessCell[] {
  const { businesses } = useStanding();
  const outcome = useOutcome();
  const roster = useRoster();
  const opened =
    outcome.kind === 'ready' && outcome.value.state === 'opened' ? outcome.value : null;
  const rows = roster.kind === 'ready' ? roster.value : null;
  return useMemo(
    () => (opened === null || rows === null ? [] : resultCells(opened, rows, businesses)),
    [opened, rows, businesses]
  );
}
