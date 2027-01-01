/** @module 책임: 펼친 시계 — 왼쪽 둥근 다이얼, 오른쪽 하루치 공고 목록 — 를 잇고, 목록에 놓을 사업장별 값을 읽는다. 고른 시각은 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { FlowText } from '@/shared/ui/flow-number';

import { Refreshing } from '@/app/(workspace)/home/_components/refreshing';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import { useDayValues } from '../hooks/use-day-values';
import { sideNote, type ClockBoard } from '../utils/clock-board';
import { awaitedHour } from '../utils/day-board';
import { inRegisteredOrder } from '../utils/day-values';
import { hourOfNow } from '../utils/hour-range';
import { slotNote } from '../utils/slot-note';
import { DayLines } from './day-lines';
import { DialLegend } from './dial-legend';
import { HourDial } from './hour-dial';
import { HourSections } from './hour-sections';

export default function ClockFull({
  board,
  refreshing
}: {
  readonly board: ClockBoard;
  readonly refreshing: boolean;
}) {
  return (
    <TileFull>
      <Refreshing active={refreshing}>
        {/* 사업장이나 날이 바뀌면 다른 공고라, 돌린 바늘과 내려 둔 자리를 잊고 다시 시작한다. */}
        <DayBoard key={`${board.day}:${board.businessIds.join()}`} board={board} />
      </Refreshing>
    </TileFull>
  );
}

function DayBoard({ board }: { readonly board: ClockBoard }) {
  const values = useDayValues(board);
  const { businesses, nameOf } = useHomeBusinesses();
  const [turned, setTurned] = useState<number | null>(null);
  const { slots, day, now } = board;
  // 바늘은 돌리기 전까지 다음 마감을 가리킨다. 보는 동안 마지막 개찰이 지나면 결과를 기다리는 그 시각에 머물고, 모두 개찰한 뒤에 펼치면 첫 시각이다.
  const next = awaitedHour(slots);
  const [awaited, setAwaited] = useState(next);
  if (next !== null && next !== awaited) setAwaited(next);
  const slotAt = (wanted: number | null) => slots.find(({ hour }) => hour === wanted);
  const picked = slotAt(turned) ?? slotAt(awaited) ?? slots[0];
  if (picked === undefined) return null;
  const { hour } = picked;
  return (
    <>
      <TileSide description={sideNote(board)}>
        <HourDial hours={slots} hour={hour} nowHour={hourOfNow(day, now)} onPick={setTurned} />
        <DialLegend />
        <DayLines lines={board.total.lines} />
      </TileSide>
      <TileSheet
        title={<FlowText roll='digits'>{`${hour}시 ${formatCount(picked.count)}`}</FlowText>}
        description={slotNote(picked, board)}
        resetKey={hour}
      >
        <HourSections
          board={board}
          picked={picked}
          values={values}
          columns={inRegisteredOrder(board.businessIds, businesses)}
          nameOf={nameOf}
        />
      </TileSheet>
    </>
  );
}
