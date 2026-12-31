/** @module 책임: 펼친 명단 칸 — 왼쪽 돋보기, 오른쪽 명단 표 — 을 잇는다. 표에서 내 사업장을 고르면 화면의 기준 사업장도 바뀌고 돋보기는 그 값까지 미끄러진다. */
'use client';

import { useCallback, useMemo } from 'react';

import type { OpeningsRoute } from '@/routing/openings';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { SheetLink } from '@/shared/ui/expand-board/sheet-link';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { ReadFull } from '@/app/(workspace)/auctions/[auctionId]/_components/read-full';
import type { NoticeValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { useLensWindow } from '../hooks/use-lens-window';
import { useNoticeRoster } from '../hooks/use-notice-roster';
import { beamDomain } from '../utils/beam';
import { rosterLines, type RosterLine } from '../utils/roster-lines';
import { referenceOf, spotsOf } from '../utils/spots';
import { firstWindow } from '../utils/stage';
import { LensStage } from './lens-stage';
import { NotBid } from './not-bid';
import { RosterTable } from './roster-table';

export default function RosterFull() {
  const { roster, standing, pick, floor, floorRate, values, notBid, replayRoute } =
    useNoticeRoster();
  return (
    <ReadFull state={roster} title='명단'>
      {(rows) => (
        <Board
          rows={rows}
          standingId={standing?.businessId ?? null}
          onStand={pick}
          floor={floor?.rate ?? null}
          floorRate={floorRate}
          values={values}
          notBid={notBid}
          replayRoute={replayRoute}
        />
      )}
    </ReadFull>
  );
}

function Board({
  rows,
  standingId,
  onStand,
  floor,
  floorRate,
  values,
  notBid,
  replayRoute
}: {
  readonly rows: readonly RosterRow[];
  readonly standingId: string | null;
  readonly onStand: (businessId: string) => void;
  readonly floor: Rate | null;
  readonly floorRate: number;
  readonly values: NoticeValues;
  readonly notBid: readonly OwnBusiness[];
  readonly replayRoute: OpeningsRoute | null;
}) {
  const reference = useMemo(() => referenceOf(values), [values]);
  const spots = useMemo(() => spotsOf(rows, standingId, reference), [rows, standingId, reference]);
  const lines = useMemo(() => rosterLines(rows, reference), [rows, reference]);
  const { look, moveTo, zoomTo, glideTo } = useLensWindow(
    firstWindow(spots),
    beamDomain(floorRate, floor)
  );
  const pickLine = useCallback(
    ({ rate, businessId }: RosterLine) => {
      glideTo(rate.at);
      if (businessId !== null) onStand(businessId);
    },
    [glideTo, onStand]
  );
  const below = rows.filter(({ low }) => low).length;
  return (
    <TileFull>
      <TileSide description='위 막대를 끌면 돋보기가 따라가요'>
        <LensStage
          spots={spots}
          floor={floor}
          floorRate={floorRate}
          look={look}
          onMove={moveTo}
          onZoom={zoomTo}
        />
      </TileSide>
      <TileSheet
        title={
          <span
            className={cn(
              'flex min-h-9 flex-wrap items-center gap-x-2.5 pr-12',
              replayRoute !== null && 'lg:pr-0'
            )}
          >
            명단 {formatCount(rows.length, '곳')}
            {below === 0 ? null : (
              <small className='text-label font-medium text-ink-3'>
                하한미달 {formatCount(below, '곳')}
              </small>
            )}
            <NotBid businesses={notBid} standingId={standingId} onPick={onStand} />
          </span>
        }
        link={
          // 좁은 창에서는 다시 보기가 서지 못해 이 화면으로 되돌아온다.
          replayRoute === null ? undefined : (
            <span className='pr-12 max-lg:hidden'>
              <SheetLink href={replayRoute}>개찰 다시 보기</SheetLink>
            </span>
          )
        }
        description='업체를 누르면 돋보기가 그 값으로 가요'
      >
        <RosterTable
          lines={lines}
          standingId={standingId}
          look={look}
          follow={look.follow}
          onPick={pickLine}
        />
      </TileSheet>
    </TileFull>
  );
}
