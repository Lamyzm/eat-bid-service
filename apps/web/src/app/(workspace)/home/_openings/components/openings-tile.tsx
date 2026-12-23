/** @module 책임: `오늘 전국 개찰` 칸을 판에 놓는다 — 어느 날의 개찰인지 제목으로 말하고, 펼친 내용과 그 자료를 손이 갈 때 미리 받는다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useOpenings } from '../hooks/use-openings';
import { usePrepareResults } from '../hooks/use-recent-results';
import { openingsTitle, openingsView } from '../utils/present-openings';
import { OpeningsFace } from './openings-face';

const OpeningsFull = lazyFull(() => import('./openings-full'));

export function OpeningsTile() {
  const state = useOpenings();
  const prepareResults = usePrepareResults();
  const view = state.kind === 'ready' ? openingsView(state.value) : null;
  const day = view?.kind === 'day' ? view : null;
  const title = openingsTitle(view);
  return (
    <BoardTile
      id='openings'
      title={title}
      fullTitle={day === null ? title : `${title} ${formatCount(day.total)}`}
      tone='sky'
      onIntent={() => {
        OpeningsFull.preload();
        if (day?.today === true) prepareResults();
      }}
      full={day === null ? null : <OpeningsFull openingDay={day} />}
    >
      <ReadFace state={state}>
        {(response) => <OpeningsFace view={openingsView(response)} />}
      </ReadFace>
    </BoardTile>
  );
}
