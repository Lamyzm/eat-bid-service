/** @module 책임: 펼친 지난 낙찰 칸을 잇는다 — 고른 것, 회차와 명단과 방식별 값, 그림 판, 오른쪽 명단. */
'use client';

import { useCallback, useMemo, useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { NoMatch } from '@/app/(workspace)/auctions/[auctionId]/_components/no-match';
import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useOfferedValues } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-offered-values';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useStanding } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-standing';
import { useValuesOf } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-values-of';
import { valuedAuctionIds } from '@/app/(workspace)/auctions/[auctionId]/_utils/first-reads';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmsOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { useNowColumn } from '../hooks/use-now-column';
import { usePastRegion } from '../hooks/use-past-region';
import { usePastRounds } from '../hooks/use-past-rounds';
import type { PastPicks } from '../hooks/use-past-view';
import { useShownRounds } from '../hooks/use-shown-rounds';
import { flipParty, namePick } from '../utils/line-pick';
import { sharesItem } from '../utils/now-column';
import { hasMixedFloor } from '../utils/past-cells';
import { shownIndexOf } from '../utils/past-view';
import { pastLines } from '../utils/past-lines';
import { spansYears } from '../utils/round-head';
import { namesStateOf, nameRows } from '../utils/round-names';
import { PastNames } from './past-names';
import { PastRead } from './past-read';
import { PastStage } from './past-stage';
import { PastTools } from './past-tools';
import './past-full.css';

/** 고른 것은 칸이 들고 있다. 접으면 이 내용은 사라지지만 고른 것은 남는다. */
export default function PastFull({ picks }: { readonly picks: PastPicks }) {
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
  const coming = useNowColumn();

  const { rounds, newestFirst, span, choices, roster } = useShownRounds(view, timed, all);
  const { book, waiting, failed } = roster;
  const compare = view.mode === 'compare';
  const now = compare || !sharesItem(view.items, notice.items) ? null : coming;

  // 날짜순은 접힌 칸이 물은 것과 같은 공고를 물어 받은 답을 그대로 쓴다.
  const values = useOfferedValues(
    useValuesOf(
      compare
        ? newestFirst
        : valuedAuctionIds(
            notice.auctionId,
            outcome.kind === 'ready' && outcome.value.state === 'opened',
            timed.toReversed().map(({ auctionId }) => auctionId)
          )
    )
  );

  const { shown, mode, added } = view;
  const lines = useMemo(
    () => pastLines({ rounds, now, businesses, standing, values, region }, { shown, mode, added }),
    [rounds, now, businesses, standing, values, region, shown, mode, added]
  );
  const isNow = (auctionId: string | null) => now !== null && auctionId === now.auctionId;
  const active = isNow(hovered ?? view.picked)
    ? rounds.length
    : shownIndexOf(rounds, [hovered, view.picked, notice.auctionId], notice.openedAt);
  const onNow = isNow(view.picked);
  const pickedRound = onNow
    ? undefined
    : rounds[shownIndexOf(rounds, [view.picked, notice.auctionId], notice.openedAt)];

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
  const nameOf = (round: Round, party: string) =>
    book.get(round.auctionId)?.find((row) => row.party === party)?.name ?? '이름 없는 업체';

  const several = compare || view.items.length !== 1;
  return (
    <TileFull>
      <TileSide>
        <div data-slot='past-head'>
          <PastRead
            round={rounds[active]}
            now={active === rounds.length ? now : null}
            year={spansYears(rounds)}
            naming={{ item: several, floorRate: hasMixedFloor(rounds) }}
          />
          <PastTools
            view={view}
            change={change}
            all={choices.everyAwarded}
            timed={choices.awarded}
            compared={choices.compared}
            span={span}
            openedAt={notice.openedAt}
            active={pickedRound?.auctionId ?? null}
            firstItems={notice.items}
          />
        </div>
        {rounds.length === 0 ? (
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
            picture={{
              rounds,
              now,
              lines,
              active,
              compare,
              offset: view.offset,
              joined: view.joined
            }}
            openId={notice.auctionId}
            items={several}
            uncounted={waiting || failed}
            nameOf={nameOf}
            onHover={setHovered}
            onPick={(auctionId) => change({ picked: auctionId })}
            onShow={showLine}
            onFirm={onFirm}
            onRemove={flipFirm}
          />
        )}
      </TileSide>
      <PastNames
        round={pickedRound}
        nowDay={onNow ? (now?.monthDay ?? null) : null}
        rows={names}
        firms={firms}
        own={own}
        pick={pick}
        state={namesStateOf(pickedRound, roster)}
      />
    </TileFull>
  );
}
