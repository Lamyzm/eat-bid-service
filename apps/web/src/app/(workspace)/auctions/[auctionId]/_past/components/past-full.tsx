/** @module 책임: 펼친 지난 낙찰 칸을 잇는다 — 고른 것, 회차와 명단과 방식별 값, 그림 판, 오른쪽 명단. */
'use client';

import { useCallback, useDeferredValue, useMemo, useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { NoMatch } from '@/app/(workspace)/auctions/[auctionId]/_components/no-match';
import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useValuesOf } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-values-of';
import { NO_VALUES } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { valuedAuctionIds } from '@/app/(workspace)/auctions/[auctionId]/_utils/first-reads';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { usePastRegion } from '../hooks/use-past-region';
import { usePastRounds } from '../hooks/use-past-rounds';
import { usePastView, type PastPicks } from '../hooks/use-past-view';
import { useShownRounds } from '../hooks/use-shown-rounds';
import { flipParty, namePick } from '../utils/line-pick';
import { hasMixedFloor } from '../utils/past-cells';
import { pastLines } from '../utils/past-lines';
import { firmsOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { namesStateOf, nameRows } from '../utils/round-names';
import { PastNames } from './past-names';
import { PastRead } from './past-read';
import { PastStage } from './past-stage';
import { PastTools } from './past-tools';
import './past-full.css';

export default function PastFull() {
  const { notice } = useAuctionScope();
  const picks = usePastView(notice.items);
  const rounds = usePastRounds(picks.view.items);
  return (
    <ReadFull state={rounds} title='이 학교 지난 낙찰'>
      {([timed, all]) => <PastBoard picks={picks} timed={timed} all={all} />}
    </ReadFull>
  );
}

function PastBoard({
  picks: { view, change, showLine, flipFirm },
  timed,
  all
}: {
  readonly picks: PastPicks;
  readonly timed: readonly Round[];
  readonly all: readonly Round[];
}) {
  const { notice } = useAuctionScope();
  const { businesses, standing } = useStanding();
  const outcome = useOutcome();
  const region = usePastRegion();
  const [hovered, setHovered] = useState<string | null>(null);

  const { rounds, newestFirst, choices, roster } = useShownRounds(view, timed, all);
  const { book, waiting, failed } = roster;
  const compare = view.mode === 'compare';

  // 날짜순은 접힌 칸이 물은 것과 같은 공고를 물어 받은 답을 그대로 쓴다.
  const read = useValuesOf(
    compare
      ? newestFirst
      : valuedAuctionIds(
          notice.auctionId,
          outcome.kind === 'ready' && outcome.value.state === 'opened',
          timed.toReversed().map(({ auctionId }) => auctionId)
        )
  );
  const values = read.kind === 'ready' ? read.value : NO_VALUES;

  const { shown, mode, added } = view;
  const lines = useMemo(
    () => pastLines({ rounds, businesses, standing, values, region }, { shown, mode, added }),
    [rounds, businesses, standing, values, region, shown, mode, added]
  );
  const indexOf = (auctionId: string | null) =>
    rounds.findIndex((round) => round.auctionId === auctionId);
  const picked = indexOf(view.picked) === -1 ? rounds.length - 1 : indexOf(view.picked);
  const active = indexOf(hovered) === -1 ? picked : indexOf(hovered);
  const pickedRound = rounds[picked];

  const ownParty = standing?.supplierPartyId ?? null;
  const own = useMemo(
    () => new Set(businesses.flatMap(({ supplierPartyId }) => supplierPartyId ?? [])),
    [businesses]
  );
  const names = useMemo(
    () =>
      pickedRound === undefined
        ? []
        : nameRows({
            round: pickedRound,
            rows: book.get(pickedRound.auctionId) ?? [],
            own,
            standingBid: pointOf(pickedRound, ownParty) !== null,
            values: values.of(pickedRound.auctionId)
          }),
    [pickedRound, book, own, ownParty, values]
  );
  const firms = useMemo(() => firmsOf(rounds, book), [rounds, book]);
  const pick = useMemo(
    () => namePick(lines, ownParty, { showLine, flipFirm }),
    [lines, ownParty, showLine, flipFirm]
  );
  const onFirm = useCallback(
    (party: string, name: string) =>
      flipParty(lines, ownParty, { showLine, flipFirm }, party, name),
    [lines, ownParty, showLine, flipFirm]
  );
  const nameOf = useCallback(
    (round: Round, party: string) =>
      book.get(round.auctionId)?.find((row) => row.party === party)?.name ?? '이름 없는 업체',
    [book]
  );
  const onPick = useCallback((auctionId: string) => change({ picked: auctionId }), [change]);

  const several = compare || view.items.length !== 1;
  const { offset, joined } = view;
  // 누른 단추와 명단을 먼저 바꾸고 그림과 표는 이어서 그린다. 표를 배치하는 시간이 길어 함께 그리면 누른 단추까지 늦게 바뀐다.
  const drawn = useDeferredValue(
    useMemo(
      () => ({
        picture: { rounds, lines, active, compare, offset, joined },
        items: several,
        uncounted: waiting || failed
      }),
      [rounds, lines, active, compare, offset, joined, several, waiting, failed]
    )
  );
  return (
    <TileFull>
      <TileSide>
        <div data-slot='past-head'>
          <PastRead
            round={rounds[active]}
            naming={{ item: several, floorRate: hasMixedFloor(rounds) }}
          />
          <PastTools
            view={view}
            change={change}
            all={choices.everyAwarded}
            timed={choices.awarded}
            compared={choices.compared}
            active={pickedRound?.auctionId ?? null}
            firstItems={notice.items}
          />
        </div>
        {drawn.picture.rounds.length === 0 ? (
          <NoMatch
            onReset={
              view.items.join(',') === notice.items.join(',')
                ? null
                : () => change({ items: notice.items, recent: true })
            }
            className='min-h-0 flex-1 rounded-panel bg-panel'
          />
        ) : (
          <PastStage
            {...drawn}
            nameOf={nameOf}
            onHover={setHovered}
            onPick={onPick}
            onShow={showLine}
            onFirm={onFirm}
          />
        )}
      </TileSide>
      <PastNames
        round={pickedRound}
        rows={names}
        firms={firms}
        own={own}
        pick={pick}
        state={namesStateOf(pickedRound, roster)}
      />
    </TileFull>
  );
}
