/** @module 책임: 명단이 나온 공고 칸의 기본 모습 — 기준 사업장의 등수, 낙찰값과의 차이, 돋보기와 점 띠 — 을 그린다. 칸이 세로로 길면 띠가 아래에, 넓으면 돋보기 옆에 선다. */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { TileCount } from '@/app/(workspace)/auctions/[auctionId]/_components/tile-count';
import type { NoticeValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { beamView } from '../utils/beam';
import { faceWords } from '../utils/face-words';
import { faceWindow, grownLens, lensView, type LensView } from '../utils/lens';
import { referenceOf, spotsOf, type Spot } from '../utils/spots';
import { Beam } from './beam';
import { Lens } from './lens';

const UPRIGHT = 560;
/** 띠가 이보다 길면 점을 키운다. */
const BEAM_ROOMY = 420;
/** 유리가 이보다 작으면 이름표가 하나도 못 선다. 띠만 남긴다. */
const LENS_MIN = 64;
/** 유리가 이보다 크면 안의 점과 글자도 같은 비율로 커진다. 끝없이 커지지는 않는다. */
const LENS_PLAIN = 128;
const LENS_GROW = 2;
/** 유리 옆에 `eatbid 추천`과 값이 서는 데 드는 폭이다. */
const ASIDE_ROOM = 118;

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

function unnamedEatbid(view: LensView): Spot | undefined {
  if (view.tags.some(({ spot }) => spot.kind === 'eatbid')) return undefined;
  return view.dots.find(({ spot }) => spot.kind === 'eatbid')?.spot;
}

function AsideTag({ spot, y }: { readonly spot: Spot; readonly y: number }) {
  return (
    <g className='fill-tile-ink text-label font-bold'>
      <PlotMark look={spot.look} x={8} y={y - 9} radius={7} />
      <text x={21} y={y - 4}>
        {spot.name}
      </text>
      <text x={21} y={y + 15} className='tabular-nums'>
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
  const upright = width < UPRIGHT || width < height * 1.5;
  const radius = upright ? Math.min(height / 2 - 40, width / 2 - 20) : height / 2 - 14;
  const lensAt = (cx: number, cy: number) => {
    const { grow, place } = grownLens({ cx, cy, radius }, LENS_PLAIN, LENS_GROW);
    return {
      grow,
      place,
      view: lensView({ place, window: faceWindow(spots), spots, floor, roomy: false })
    };
  };
  const cy = upright ? radius + 8 : height / 2;
  const middle = lensAt(upright ? width / 2 : radius + 30, cy);
  // 유리가 작아 eatbid 값의 이름이 안에 못 서면 유리를 옆으로 밀고 빈 쪽에 적는다.
  const outside =
    upright && width - 2 * radius > ASIDE_ROOM ? unnamedEatbid(middle.view) : undefined;
  const lens = outside === undefined ? middle : lensAt(width - radius - 10, cy);
  const y = upright ? height - 44 : height / 2;
  const beam = beamView({
    from: upright ? 14 : 10,
    to: width - (upright ? 14 : 50),
    y,
    radius: upright ? (width < BEAM_ROOMY ? 3 : 4.5) : 6,
    floorRate,
    floor,
    spots
  });
  return (
    <>
      <Beam view={beam} y={y} floor={floor} />
      {radius < LENS_MIN ? null : (
        <>
          <Lens {...lens} />
          {outside === undefined ? null : <AsideTag spot={outside} y={cy} />}
        </>
      )}
    </>
  );
}
