/** @module 책임: 명단이 나온 공고 칸의 기본 모습 — 기준 사업장의 등수, 낙찰값과의 차이, 돋보기와 점 띠 — 을 그린다. */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { TileCount } from '@/app/(workspace)/auctions/[auctionId]/_components/tile-count';
import type { NoticeValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { faceFigure } from '../utils/face-figure';
import { faceWords } from '../utils/face-words';
import { referenceOf, spotsOf, type Spot } from '../utils/spots';
import { Beam } from './beam';
import { Lens } from './lens';

export function RosterFace({
  rows,
  standingId,
  floor,
  floorRate,
  values,
  absent
}: {
  readonly rows: readonly RosterRow[];
  readonly standingId: string | null;
  readonly floor: Rate | null;
  readonly floorRate: number;
  readonly values: NoticeValues;
  /** 기준 사업장이 이 공고에 넣지 않았다. */
  readonly absent: boolean;
}) {
  const words = faceWords({ rows, standingId, floor, national: values.national, absent });
  const spots = spotsOf(rows, standingId, referenceOf(values));
  return (
    <>
      {words.number.kind === 'place' ? (
        <TileNumber size='hero' unit='등'>
          <TileCount value={words.number.place} />
        </TileNumber>
      ) : (
        <TileNumber size='lead'>{words.number.text}</TileNumber>
      )}
      <TileCaption>
        {words.lines.map((line) => (
          <span key={line} className='block'>
            {line}
          </span>
        ))}
      </TileCaption>
      <TileFigure>
        <BoardPlot label={`명단 ${rows.length}곳이 넣은 값`}>
          {({ width, height }) => (
            <FacePlot
              width={width}
              height={height}
              spots={spots}
              floor={floor}
              floorRate={floorRate}
            />
          )}
        </BoardPlot>
      </TileFigure>
    </>
  );
}

function AsideTag({ spot, x, y }: { readonly spot: Spot; readonly x: number; readonly y: number }) {
  return (
    <g className='fill-tile-ink text-label font-bold'>
      <PlotMark look={spot.look} x={x + 8} y={y - 9} radius={7} />
      <text x={x + 21} y={y - 4}>
        {spot.name}
      </text>
      <text x={x + 21} y={y + 15} className='tabular-nums'>
        {formatValuePercent(spot.rate.text)}
      </text>
    </g>
  );
}

function FacePlot({
  width,
  height,
  spots,
  floor,
  floorRate
}: {
  readonly width: number;
  readonly height: number;
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
}) {
  const { beam, beamY, lens, aside } = faceFigure({ width, height, spots, floor, floorRate });
  return (
    <>
      <Beam view={beam} y={beamY} floor={floor} />
      {lens === null ? null : <Lens {...lens} />}
      {aside === null ? null : <AsideTag {...aside} />}
    </>
  );
}
