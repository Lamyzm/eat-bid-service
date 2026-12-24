/** @module 책임: 명단이 나온 공고 칸의 기본 모습 — 기준 사업장의 등수, 낙찰값과의 차이, 돋보기와 점 띠 — 을 그린다. 칸이 세로로 길면 띠가 아래에, 넓으면 돋보기 옆에 선다. */
'use client';

import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { TileCount } from '@/app/(workspace)/auctions/[auctionId]/_components/tile-count';
import type { NoticeValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { beamView } from '../utils/beam';
import { faceWords } from '../utils/face-words';
import { faceWindow, lensView, type LensPlace } from '../utils/lens';
import { referenceOf, spotsOf, type Spot } from '../utils/spots';
import { Beam } from './beam';
import { Lens } from './lens';

const UPRIGHT = 560;
/** 유리가 이보다 작으면 이름표가 하나도 못 선다. 띠만 남긴다. */
const LENS_MIN = 52;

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
  const upright = width < UPRIGHT || width < height * 1.5;
  const radius = upright ? Math.min(height / 2 - 40, width / 2 - 20) : height / 2 - 14;
  const place: LensPlace = upright
    ? { cx: width / 2, cy: radius + 8, radius }
    : { cx: radius + 30, cy: height / 2, radius };
  const y = upright ? height - 44 : height / 2;
  const beam = beamView({
    from: upright ? 14 : 10,
    to: width - (upright ? 14 : 50),
    y,
    radius: upright ? 3 : 6,
    floorRate,
    floor,
    spots
  });
  return (
    <>
      <Beam view={beam} y={y} floor={floor} />
      {radius < LENS_MIN ? null : (
        <Lens
          place={place}
          view={lensView({ place, window: faceWindow(spots), spots, floor, roomy: false })}
        />
      )}
    </>
  );
}
