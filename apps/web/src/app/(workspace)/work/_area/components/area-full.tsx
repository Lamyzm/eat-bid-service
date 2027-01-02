/** @module 책임: 펼친 `참가 제한 지역` — 왼쪽 한 시도의 시군구 타일이나 시도를 고르는 지도, 오른쪽 같은 조건의 공고 목록 — 을 잇는다. 누른 지역은 바로 목록의 조건이 되고 주소에만 남는다. */
'use client';

import { useRef, useState, type ReactNode } from 'react';

import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { ReadFull, Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useNationwideAreas } from '@/app/(workspace)/work/_hooks/use-nationwide-areas';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { areaToggle } from '@/app/(workspace)/work/_utils/notice-change';
import { nationalAreas } from '@/entities/open-notice/utils/areas';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import { firstSido, sidoBoard, sidoViews, unknownArea } from '../utils/present-area-full';
import { AreaMap } from './area-map';
import { AreaSeats } from './area-seats';
import './area.css';

export default function AreaFull({ list }: { readonly list: ReactNode }) {
  const state = useNoticeSummary();
  return (
    <ReadFull state={state}>
      {(summary, refreshing) => (
        <TileFull>
          <Refreshing active={refreshing}>
            <AreaPicker summary={summary} />
          </Refreshing>
          {list}
        </TileFull>
      )}
    </ReadFull>
  );
}

function AreaPicker({ summary }: { readonly summary: NoticeSummary }) {
  const { change } = useNoticeSearch();
  const [look, setLook] = useState(() => firstSido(summary));
  // 지역을 고르지 않았으면 어느 시도부터 보일지 모른다. 지도에서 시작한다.
  const [onMap, setOnMap] = useState(summary.areas.kind === 'nationwide');
  const box = useRef<HTMLDivElement>(null);
  const board = look === null || onMap ? null : sidoBoard(summary, look, []);
  const national = useNationwideAreas(
    board !== null && (board.whole === null || board.seats.some(({ button }) => button === null))
  );
  const turn = (next: boolean) => {
    setOnMap(next);
    // 누른 것이 사라지므로 새로 선 그림으로 초점을 옮긴다.
    box.current?.focus();
  };
  return (
    <TileSide description={board === null ? '시도를 고르면 시군구가 보여요' : undefined}>
      <div ref={box} data-slot='area-picker' tabIndex={-1}>
        {board === null || look === null ? (
          <AreaMap
            sidos={sidoViews(summary)}
            // 전국을 보는 동안에는 고른 시도가 없다.
            look={summary.areas.kind === 'nationwide' ? null : look}
            onLook={(sidoCode) => {
              setLook(sidoCode);
              turn(false);
            }}
          />
        ) : (
          <AreaSeats
            board={
              national.response === null
                ? board
                : sidoBoard(summary, look, nationalAreas(national.response))
            }
            isNaming={national.isWaiting}
            unknown={unknownArea(summary)}
            onToggle={(area) => change(areaToggle(summary, area))}
            onUnknown={(areaUnknown) => change({ areaUnknown })}
            onOthers={() => turn(true)}
          />
        )}
      </div>
    </TileSide>
  );
}
