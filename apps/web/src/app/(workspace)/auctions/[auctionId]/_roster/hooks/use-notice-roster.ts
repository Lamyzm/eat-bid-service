/** @module 책임: 명단이 나온 공고 칸의 접힌 모습과 펼친 모습이 함께 쓰는 재료 — 명단, 기준 사업장, 사업장마다의 결과, 하한, 이 공고의 eatbid 값, 넣지 않은 사업장 — 를 모은다. */
'use client';

import { useMemo } from 'react';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useRoster } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-roster';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { NO_VALUES } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type { Floor } from '../utils/face-words';
import { replayRouteOf } from '../utils/replay-route';
import { resultCells } from '../utils/result-cells';

/** 하한율을 모르는 공고의 띠가 서는 자리다. 학교급식 공고의 대부분이 90%다. */
const USUAL_FLOOR_RATE = 90;

export function useNoticeRoster() {
  const { notice } = useAuctionScope();
  const { businesses, standing, pick } = useStanding();
  const outcome = useOutcome();
  const roster = useRoster();
  const values = useEatbidValues();
  const opened =
    outcome.kind === 'ready' && outcome.value.state === 'opened' ? outcome.value : null;
  const said = opened?.floor ?? null;
  const floor = useMemo(
    (): Floor | null =>
      said === null ? null : { rate: rateOf(said.rate.value), amount: said.amount.amount },
    [said]
  );
  const notBid = useMemo(() => {
    const out = new Set(
      (opened?.rows ?? []).flatMap((row) => (row.result === 'not-bid' ? [row.businessId] : []))
    );
    return businesses.filter(({ businessId }) => out.has(businessId));
  }, [opened, businesses]);
  const rows = roster.kind === 'ready' ? roster.value : null;
  const cells = useMemo(
    () => (opened === null || rows === null ? [] : resultCells(opened, rows, businesses)),
    [opened, rows, businesses]
  );
  return {
    roster: outcome.kind === 'failed' ? outcome : roster,
    standing,
    pick,
    cells,
    floor,
    floorRate: Number(notice.floorRate ?? USUAL_FLOOR_RATE),
    /** 기준 사업장이 이 공고에 넣지 않은 것을 안다. 명단에 없다고 넣지 않은 것은 아니다. */
    absent: notBid.some(({ businessId }) => businessId === standing?.businessId),
    values: (values.kind === 'ready' ? values.value : NO_VALUES).of(notice.auctionId),
    notBid,
    /** 이 공고를 처음부터 다시 보는 주소다. 유찰처럼 다시 볼 장면이 없으면 null이다. */
    replayRoute: opened === null || opened.outcome.state === 'failed' ? null : replayRouteOf(notice)
  };
}
