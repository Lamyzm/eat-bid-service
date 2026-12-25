/** @module 책임: 펼친 지난 낙찰 칸을 잇는다 — 고른 것, 회차와 명단과 방식별 값, 그림 판, 오른쪽 명단. */
'use client';

import { useCallback, useMemo, useState } from 'react';

import { Button } from '@/shared/ui/button';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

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
import { useRoundBook } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-round-book';
import { hasMixedFloor } from '../utils/past-cells';
import { lineKeyOf, pastLines } from '../utils/past-lines';
import { comparedOf, RECENT_COUNT } from '../utils/past-view';
import { firmsOf, withPoints } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';
import { nameRows } from '../utils/round-names';
import { PastNames, type NamePick } from './past-names';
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

  const compare = view.mode === 'compare';
  const awarded = useMemo(() => timed.filter(({ win }) => win !== null), [timed]);
  const everyAwarded = useMemo(() => all.filter(({ win }) => win !== null), [all]);
  // 고른 것 전체(`view`)에 묶으면 세로축이나 선만 바꿔도 회차와 줄이 새로 생겨 표와 명단까지 다시 그린다. 쓰는 것만 꺼내 묶는다.
  const { shown, mode, added, compared: chosen } = view;
  const compared = useMemo(() => comparedOf({ compared: chosen }, awarded), [chosen, awarded]);
  const bare = useMemo(
    () =>
      compare
        ? everyAwarded.filter(({ auctionId }) => compared.includes(auctionId))
        : view.recent
          ? awarded.slice(-RECENT_COUNT)
          : awarded,
    [compare, everyAwarded, compared, view.recent, awarded]
  );
  const newestFirst = useMemo(() => bare.toReversed().map(({ auctionId }) => auctionId), [bare]);
  const { book, waiting, failed } = useRoundBook(newestFirst);
  const rounds = useMemo(() => bare.map((round) => withPoints(round, book)), [bare, book]);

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
  const flipParty = useCallback(
    (party: string, name: string) => {
      const key = lineKeyOf(lines, party, ownParty);
      const line = lines.find((each) => each.key === key);
      if (line === undefined) flipFirm(party, name);
      else showLine(line.key, !line.on);
    },
    [lines, ownParty, flipFirm, showLine]
  );
  const pick = useMemo((): NamePick => {
    const lineOf = (party: string | null, key: string | null) =>
      lines.find((line) =>
        key === null
          ? line.key === lineKeyOf(lines, party ?? '', ownParty) || line.added?.party === party
          : line.key === key
      );
    return {
      swatchOf: ({ party, line }) => {
        const found = lineOf(party, line);
        return found?.on === true ? found.look.swatch : null;
      },
      flip: ({ party, line, name }) => {
        if (party !== null) return flipParty(party, name);
        const found = lineOf(null, line);
        if (found !== undefined) showLine(found.key, !found.on);
      }
    };
  }, [lines, ownParty, flipParty, showLine]);
  const nameOf = (round: Round, party: string) =>
    book.get(round.auctionId)?.find((row) => row.party === party)?.name ?? '이름 없는 업체';

  const several = compare || view.items.length !== 1;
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
            all={everyAwarded}
            timed={awarded}
            compared={compared}
            active={pickedRound?.auctionId ?? null}
            firstItems={notice.items}
          />
        </div>
        {rounds.length === 0 ? (
          <div className='grid min-h-0 flex-1 place-content-center justify-items-center gap-2 rounded-panel bg-panel text-control text-ink-3'>
            <p>이 조건에 맞는 공고가 없어요</p>
            {view.items.join(',') === notice.items.join(',') ? null : (
              <Button
                variant='neutral'
                size='md'
                onClick={() => change({ items: notice.items, recent: true })}
              >
                초기화
              </Button>
            )}
          </div>
        ) : (
          <PastStage
            picture={{
              rounds,
              lines,
              active,
              compare,
              offset: view.offset,
              joined: view.joined
            }}
            items={several}
            uncounted={waiting || failed}
            nameOf={nameOf}
            onHover={setHovered}
            onPick={(auctionId) => change({ picked: auctionId })}
            onShow={showLine}
            onFirm={flipParty}
          />
        )}
      </TileSide>
      <PastNames
        round={pickedRound}
        rows={names}
        firms={firms}
        own={own}
        pick={pick}
        state={
          pickedRound === undefined || book.has(pickedRound.auctionId)
            ? 'ready'
            : waiting
              ? 'waiting'
              : failed
                ? 'failed'
                : 'ready'
        }
      />
    </TileFull>
  );
}
