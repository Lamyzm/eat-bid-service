/** @module 책임: 재생하는 장면에 맞는 명단을 세운다. 점이 찍히는 동안은 최근에 넣은 업체부터, 낙찰이 나오면 금액이 낮은 업체부터 보인다. */
'use client';

import { useCallback, useMemo } from 'react';

import { formatCount } from '@/shared/lib/number-format';

import { usePlayer } from '../hooks/use-player';
import { useRosterFocus } from '../hooks/use-roster-focus';
import { useRosterPlace } from '../hooks/use-roster-place';
import type { Player } from '../utils/player';
import type { Film } from '../utils/replay-picture';
import {
  recentLines,
  resultLines,
  rosterMomentAt,
  sameRosterMoment,
  type RosterLine
} from '../utils/roster-list';
import { RosterRow } from './roster-row';

/** 점이 찍히는 동안에는 보이는 만큼만 그린다. 가장 큰 창에도 이보다 적게 들어간다. */
const SEEN_WHILE_COUNTING = 64;

/** 스크롤 막대의 자리를 비워 두어 행이 늘어 막대가 서도 금액이 옆으로 밀리지 않는다. */
const BOX =
  'min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3.5 [scrollbar-gutter:stable]';

/** 머리도 같은 자리를 비워 두어 `기초금액 대비`와 그 아래 금액의 오른쪽 끝이 맞는다. */
const HEAD =
  'flex shrink-0 items-baseline justify-between overflow-hidden px-4.5 pt-3 pb-2 [scrollbar-gutter:stable]';

export function ReplayRoster({
  film: { replay, player },
  pickedId,
  onPick
}: {
  readonly film: Film;
  readonly pickedId: string | null;
  readonly onPick: (bidId: string) => void;
}) {
  const bidCount = replay.bids.length;
  const momentOf = useCallback(
    ({ timeline, time }: Player) => rosterMomentAt(timeline, bidCount, time),
    [bidCount]
  );
  const moment = usePlayer(player, momentOf, sameRosterMoment);
  const playing = usePlayer(player, isPlaying);
  const lines = useMemo(() => {
    switch (moment.kind) {
      case 'counting':
        return recentLines(replay, moment.placed, SEEN_WHILE_COUNTING);
      case 'placed':
        return recentLines(replay, bidCount);
      case 'result':
        return resultLines(replay);
    }
  }, [replay, moment, bidCount]);
  const ranked = moment.kind === 'result';
  const { stopId, ...focus } = useRosterFocus(lines, moment.kind);
  const order = ranked ? '기초금액 대비' : '넣은 순서';

  return (
    <>
      <p className={HEAD}>
        <span className='text-control font-bold tabular-nums'>
          {moment.kind === 'counting'
            ? formatCount(moment.placed, '곳')
            : `참여 ${formatCount(bidCount, '곳')}`}
        </span>
        <span key={order} className='text-label font-semibold text-replay-soft'>
          {order}
        </span>
      </p>
      <div className='contents' {...focus}>
        {moment.kind === 'counting' ? (
          <CountingList placed={moment.placed} {...{ lines, pickedId, stopId, onPick }} />
        ) : (
          <RestingList
            key={moment.kind}
            ranked={ranked}
            faded={ranked || moment.dimmed}
            appears={ranked && playing}
            {...{ lines, pickedId, stopId, onPick }}
          />
        )}
      </div>
    </>
  );
}

const isPlaying = ({ playing }: Player) => playing;

interface ListProps {
  readonly lines: readonly RosterLine[];
  readonly pickedId: string | null;
  readonly stopId: string | null;
  readonly onPick: (bidId: string) => void;
}

/**
 * 업체가 한 곳씩 늘어나는 명단이다. 새 업체가 맨 위에 서면 나머지가 한 행씩 내려가는데, 행은 제 차례의 자리에 그대로 두고 목록을 통째로 옮긴다. 이미 있는
 * 행을 다시 배치하지 않아 화면 밀림이 없다.
 */
function CountingList({ placed, ...rows }: ListProps & { readonly placed: number }) {
  return (
    <div className={BOX}>
      <ul className='relative h-8' style={{ translate: `0 ${100 * placed}%` }}>
        <Rows {...rows} stacked ranked={false} faded={false} />
      </ul>
    </div>
  );
}

function RestingList({
  ranked,
  faded,
  appears,
  ...rows
}: ListProps & {
  readonly ranked: boolean;
  /** 하한미달이 드러난 뒤다. */
  readonly faded: boolean;
  readonly appears: boolean;
}) {
  const box = useRosterPlace();
  return (
    <ul ref={box} data-appears={appears} className={BOX}>
      <Rows {...rows} ranked={ranked} faded={faded} />
    </ul>
  );
}

function Rows({
  lines,
  pickedId,
  stopId,
  ...row
}: ListProps & {
  readonly stacked?: boolean;
  readonly ranked: boolean;
  readonly faded: boolean;
}) {
  return lines.map((line) => (
    <RosterRow
      key={line.kind === 'bid' ? line.bid.id : line.kind}
      line={line}
      picked={line.kind === 'bid' && line.bid.id === pickedId}
      isStop={line.kind === 'bid' && line.bid.id === stopId}
      {...row}
    />
  ));
}
