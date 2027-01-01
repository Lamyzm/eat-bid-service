/** @module 책임: 펼친 지난 낙찰 칸을 잇는다 — 고른 것, 머리글과 고르는 줄, 그림 판, 오른쪽 명단. 전체 기간도 같은 틀에 세워 고르는 줄이 그대로 남는다. */
'use client';

import { useState } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { NoMatch } from '@/app/(workspace)/auctions/[auctionId]/_components/no-match';
import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { usePastRounds } from '../hooks/use-past-rounds';
import type { PastPicks } from '../hooks/use-past-view';
import { useRoundChoices } from '../hooks/use-round-choices';
import { useRoundNames } from '../hooks/use-round-names';
import { useRoundsPicture } from '../hooks/use-rounds-picture';
import { useWholePicture } from '../hooks/use-whole-picture';
import { useWholeRound } from '../hooks/use-whole-round';
import { hasMixedFloor } from '../utils/past-cells';
import { seesWhole } from '../utils/past-view';
import { spansYears } from '../utils/round-head';
import { PastNames } from './past-names';
import { PastRead } from './past-read';
import { PastStage } from './past-stage';
import { PastTools } from './past-tools';
import { WholeNames } from './whole-names';
import { WholeView } from './whole-view';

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
  picks,
  timed,
  all
}: {
  readonly picks: PastPicks;
  readonly timed: readonly Round[];
  readonly all: readonly Round[];
}) {
  const { view, change, showLine, flipFirm } = picks;
  const { notice } = useAuctionScope();
  const [hovered, setHovered] = useState<string | null>(null);
  const choices = useRoundChoices(view.compared, timed, all);
  // 도구 줄이 사라졌다 다시 서면 열어 둔 창이 닫히고 초점을 잃는다. 두 그림의 재료를 함께 들고 아래 판만 바꾼다. 보지 않는 쪽은 읽지 않는다.
  const few = useRoundsPicture(view, choices, timed, hovered);
  const names = useRoundNames(few, picks);
  const whole = useWholePicture(view, hovered);
  const roster = useWholeRound(whole, all);

  const isWhole = seesWhole(view);
  const compare = view.mode === 'compare';
  const several = compare || view.items.length !== 1;
  const { rounds, now, lines, active } = few;
  const picked = isWhole ? whole.picked : few.picked;
  const year = isWhole || spansYears(rounds);
  const isFirst = view.items.join(',') === notice.items.join(',');
  const onReset = isFirst
    ? null
    : () => change({ items: notice.items, ...(isWhole ? {} : { reach: 'few' }) });
  const onPick = (auctionId: string) => change({ picked: auctionId });
  return (
    <TileFull>
      <TileSide>
        <div data-slot='past-head'>
          <PastRead
            round={isWhole ? roster.told : rounds[active]}
            now={!isWhole && active === rounds.length ? now : null}
            year={year}
            naming={{ item: several, floorRate: isWhole || hasMixedFloor(rounds) }}
          />
          <PastTools
            view={view}
            change={change}
            choices={choices}
            // 품목을 바꿔 다시 읽는 동안에는 앞 품목의 건수를 새 품목 이름 옆에 적지 않는다.
            whole={whole.read.kind === 'ready' && !whole.read.refreshing ? whole.history : null}
            openedAt={notice.openedAt}
            active={picked?.auctionId ?? null}
            firstItems={notice.items}
          />
        </div>
        {isWhole ? (
          <WholeView
            read={whole.read}
            picture={{
              ...whole,
              winner: roster.told?.win.name ?? null,
              openId: notice.auctionId
            }}
            onReset={onReset}
            onHover={setHovered}
            onPick={onPick}
            onShow={showLine}
          />
        ) : rounds.length === 0 ? (
          <NoMatch onReset={onReset} className='min-h-0 flex-1 rounded-panel bg-panel' />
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
            uncounted={few.roster.waiting || few.roster.failed}
            nameOf={names.nameOf}
            onHover={setHovered}
            onPick={onPick}
            onShow={showLine}
            onFirm={names.onFirm}
            onRemove={flipFirm}
          />
        )}
      </TileSide>
      {isWhole ? (
        <WholeNames
          round={roster.round}
          rows={roster.names}
          state={roster.state}
          onRetry={roster.retry}
        />
      ) : (
        <PastNames
          round={few.picked}
          nowDay={few.onNow ? (now?.monthDay ?? null) : null}
          year={year}
          rows={names.rows}
          firms={names.firms}
          own={names.own}
          pick={names.pick}
          state={names.state}
        />
      )}
    </TileFull>
  );
}
