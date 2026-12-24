/** @module 책임: 펼친 `eatbid 값이었다면` 칸을 잇는다. 기준 사업장이 넣은 공고가 있으면 실제 값과 방식마다의 값을, 없으면 전국 값과 실제 낙찰을 견준다. */
'use client';

import { useMemo } from 'react';

import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useEatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-eatbid-values';
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { useRounds } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { itemNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import {
  joinReads,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { countReplay } from '../utils/replay-count';
import { nationalRows } from '../utils/national-rows';
import { presentReplay, replayedRounds } from '../utils/replay-rows';
import { NationalBoard } from './national-board';
import { ReplayBoard } from './replay-board';
import './replay-full.css';

const SHEET = '공고마다 넣은 값과 등수';

export default function ReplayFull() {
  const { notice } = useAuctionScope();
  const { standing, registered } = useStanding();
  const reads = joinReads(registered, joinReads(useRounds(), useEatbidValues()));
  const item = itemNameOf(notice.items);
  return (
    <ReadFull state={reads} title={SHEET}>
      {([, [rounds, values]]) => {
        const own = replayedRounds(rounds, values);
        return standing === null || own.length === 0 ? (
          <NationalBoard
            item={item}
            name={standing?.name ?? null}
            modelIds={values.modelIds}
            rows={nationalRows(rounds, values)}
          />
        ) : (
          <Replayed item={item} rounds={own} values={values} standing={standing} />
        );
      }}
    </ReadFull>
  );
}

function Replayed({
  item,
  rounds,
  values,
  standing
}: {
  readonly item: string | null;
  readonly rounds: readonly Round[];
  readonly values: EatbidValues;
  readonly standing: OwnBusiness;
}) {
  return (
    <ReadFull state={useListed(rounds)} title={SHEET}>
      {(listed) => (
        <ReplayBoard
          item={item}
          name={standing.name}
          since={rounds[0]?.openedAt ?? null}
          picked={countReplay(rounds, values, standing).picked}
          sheet={presentReplay(listed, values, standing)}
        />
      )}
    </ReadFull>
  );
}

/** 회차 응답은 최근 공고에만 점을 싣는다. 등수를 다시 매기려면 넣은 공고마다의 명단이 모두 있어야 한다. */
function useListed(rounds: readonly Round[]): ReadState<readonly Round[]> {
  const { book, waiting, failed, retry } = useRoundBook(
    rounds.toReversed().map(({ auctionId }) => auctionId)
  );
  const listed = useMemo(() => rounds.map((round) => withPoints(round, book)), [rounds, book]);
  if (failed) return { kind: 'failed', retry };
  return waiting ? { kind: 'pending' } : { kind: 'ready', value: listed, refreshing: false };
}
