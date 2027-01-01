/** @module 책임: `오늘 넣을 공고` 칸을 판에 놓는다 — 사업장이 있는 계정의 다이얼과 없는 계정의 번호 적기를 고르고, 펼칠 것이 있는지와 펼친 제목을 정한다. */
'use client';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useClockBoard } from '../hooks/use-clock-board';
import { CLOCK_TILE, REGISTER_TITLE } from '../utils/tile';
import { DayDial, DayDialSkeleton } from './day-dial';
import { RegisterFace } from './register-face';
import './dial-face.css';
// 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './day-lines.css';
import './value-grid.css';

const ClockFull = lazyFull(() => import('./clock-full'));

export function ClockTile({
  openings
}: {
  /** 사업장이 없는 계정이 보는 오늘 전국 개찰 수다. */
  readonly openings: ReactNode;
}) {
  const state = useHome();
  if (state.kind !== 'ready')
    return (
      <BoardTile {...CLOCK_TILE} skeleton={<DayDialSkeleton />}>
        <ReadFace state={state} skeleton={<DayDialSkeleton />}>
          {() => null}
        </ReadFace>
      </BoardTile>
    );
  return state.value.businesses.length === 0 ? (
    <BoardTile {...CLOCK_TILE} title={REGISTER_TITLE} skeleton={<DayDialSkeleton />}>
      <RegisterFace openings={openings} />
    </BoardTile>
  ) : (
    <DayTile home={state.value} homeRefreshing={state.refreshing} />
  );
}

function DayTile({
  home,
  homeRefreshing
}: {
  readonly home: MyHomeV2Response;
  readonly homeRefreshing: boolean;
}) {
  const state = useClockBoard(home, !homeRefreshing);
  const board = state.kind === 'ready' ? state.value : null;
  const refreshing = state.kind === 'ready' && state.refreshing;
  const { asOf } = home.basis;
  const { title, count } = board?.total ?? { title: CLOCK_TILE.title, count: null };
  return (
    <BoardTile
      {...CLOCK_TILE}
      title={title}
      fullTitle={count === null || refreshing ? title : `${title} ${formatCount(count)}`}
      phoneFlow
      skeleton={<DayDialSkeleton />}
      onIntent={ClockFull.preload}
      full={
        board === null || board.slots.length === 0 ? null : (
          <ClockFull board={board} refreshing={refreshing} />
        )
      }
    >
      <ReadFace state={state} skeleton={<DayDialSkeleton />}>
        {(value) => <DayDial board={value} asOf={asOf} />}
      </ReadFace>
    </BoardTile>
  );
}
