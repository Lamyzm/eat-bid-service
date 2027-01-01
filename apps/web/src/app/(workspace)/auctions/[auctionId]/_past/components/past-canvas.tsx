/**
 * @module 책임: 펼친 지난 낙찰의 가운데 그림을 그린다 — 지역 낙찰 띠, 참여 업체의 점, 다른 내 사업장, 켠 줄의 점과 선. 공고 비교에서는 업체 점을 짚으면 등수와 값이
 * 뜨고 누르면 그 업체의 줄을 켠다.
 */
'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';

import {
  BoardPlot,
  type PlotBox
} from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { crowdPath, crowdSwarm, type CrowdDot } from '../utils/past-crowd';
import { columnCount, drawnNow, pictureScale, type PastPicture } from '../utils/past-picture';
import { pastPlot, type PastPlot } from '../utils/past-plot';
import { PAST_PLOT_HEIGHT } from '../utils/past-scale';
import { DotTip } from './dot-tip';
import { NowMarks } from './now-marks';
import { GroupDots, RegionBands, Swarm } from './past-layers';
import { PastGrid, PastJoins, PastLeads, PastMarks, PastRooms } from './past-plot';

/** 짚은 자리에서 이 안의 가장 가까운 점을 고른다. */
const REACH = 15;

/** 지금 그려진 업체 점과 그림의 배율이다. 포인터가 짚은 점을 찾을 때 읽는다. */
interface DrawnDots {
  readonly dots: readonly CrowdDot[];
  readonly unit: number;
}

export function PastCanvas({
  picture,
  nameOf,
  onFirm
}: {
  readonly picture: PastPicture;
  readonly nameOf: (round: Round, party: string) => string;
  readonly onFirm: (party: string, name: string) => void;
}) {
  const { rounds, compare } = picture;
  const [found, setFound] = useState<CrowdDot | null>(null);
  const drawn = useRef<DrawnDots | null>(null);
  const keep = useCallback((next: DrawnDots | null) => {
    drawn.current = next;
  }, []);
  const dotAt = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return nearest(drawn.current, event.clientX - box.left, event.clientY - box.top);
  };
  return (
    <BoardPlot
      label={`${compare ? '고른' : '이 학교'} 공고 ${rounds.length}건의 낙찰값과 참여 업체 값. 숫자는 아래 표에 있어요`}
      minHeight={PAST_PLOT_HEIGHT}
      svgProps={{
        onPointerMove: (event) => {
          if (!compare || event.pointerType === 'touch') return;
          const dot = dotAt(event);
          setFound((before) =>
            before?.party === dot?.party && before?.index === dot?.index ? before : dot
          );
        },
        onPointerLeave: () => setFound(null),
        onClick: (event) => {
          const dot = compare ? dotAt(event) : null;
          const round = dot === null ? undefined : rounds[dot.index];
          if (dot === null || round === undefined) return;
          setFound(null);
          onFirm(dot.party, nameOf(round, dot.party));
        }
      }}
    >
      {(box) => <Drawing {...box} picture={picture} found={found} nameOf={nameOf} onDrawn={keep} />}
    </BoardPlot>
  );
}

function Drawing({
  width,
  height,
  unit,
  picture,
  found,
  nameOf,
  onDrawn
}: PlotBox & {
  readonly picture: PastPicture;
  readonly found: CrowdDot | null;
  readonly nameOf: (round: Round, party: string) => string;
  readonly onDrawn: (drawn: DrawnDots | null) => void;
}) {
  const { rounds, now, lines, active, compare, offset, joined } = picture;
  const isOn = (key: string) => lines.some((line) => line.key === key && line.on);
  const crowd = isOn('crowd');
  const floor = isOn('floor');
  const scale = useMemo(
    () => pictureScale({ rounds, now, offset, compare }, height),
    [rounds, now, height, offset, compare]
  );
  const past = (width * rounds.length) / columnCount({ rounds, now });
  const coming = useMemo(() => (now === null ? null : drawnNow(now, lines)), [now, lines]);
  // 가리키는 공고(`active`)는 넣지 않는다. 마우스가 지날 때마다 바뀌는 것은 값표로 가는 줄뿐이다.
  const plot = useMemo(
    () =>
      pastPlot({
        width: past,
        leadTo: width,
        scale,
        rounds,
        joined,
        wide: compare,
        floor,
        series: lines.filter(({ kind, on }) => kind === 'value' && on)
      }),
    [past, width, scale, rounds, joined, compare, floor, lines]
  );
  const { column } = plot;
  const dots = useMemo(
    () => (crowd && compare ? crowdSwarm(rounds, column, scale) : null),
    [crowd, compare, rounds, column, scale]
  );
  const haze = useMemo(
    () => (crowd && !compare ? crowdPath(rounds, column, scale) : null),
    [crowd, compare, rounds, column, scale]
  );
  useEffect(() => {
    onDrawn(dots === null ? null : { dots: dots.dots, unit });
  }, [onDrawn, dots, unit]);
  const region = lines.find(({ kind, on }) => kind === 'region' && on);
  const group = lines.find(({ kind, on }) => kind === 'group' && on);
  const pointed = found === null ? undefined : rounds[found.index];
  return (
    <>
      <PastGrid ticks={scale.ticks} width={width} zero={offset} />
      {region === undefined ? null : (
        <RegionBands rounds={rounds} line={region} column={column} scale={scale} />
      )}
      {haze === null ? null : (
        <path
          d={haze}
          className='fill-none stroke-plot-haze'
          strokeWidth={4}
          strokeLinecap='round'
        />
      )}
      {dots === null ? null : <Swarm swarm={dots} found={found} />}
      <PastRooms plot={plot} />
      {group?.parties === undefined ? null : (
        <GroupDots rounds={rounds} parties={group.parties} column={column} scale={scale} />
      )}
      <PastJoins plot={plot} />
      <PastLeads plot={plot} active={active} />
      <PastMarks plot={plot} />
      {coming === null ? null : (
        <g transform={`translate(${past} 0)`}>
          <NowMarks
            now={coming}
            scale={scale}
            column={column}
            radius={plot.radius}
            led={active === rounds.length}
          />
        </g>
      )}
      <FloorNotes plot={plot} floor={floor} low={height - scale.bottom - 16} />
      {found === null || pointed === undefined ? null : (
        <DotTip dot={found} round={pointed} name={nameOf(pointed, found.party)} width={width} />
      )}
    </>
  );
}

/** 하한율이 다른 공고에 그 하한율을 적는다. */
const FloorNotes = memo(function FloorNotes({
  plot: { column, columns },
  floor,
  low
}: {
  readonly plot: PastPlot;
  readonly floor: boolean;
  /** 하한이 축 밖일 때 적는 자리다. 아래 끝의 세모 위다. */
  readonly low: number;
}) {
  return columns.map(({ round, x, floorY, note }) =>
    note === null || (floorY === null && !floor) ? null : (
      <text
        key={round.auctionId}
        x={x}
        y={floorY === null ? low : floorY + 17}
        textAnchor='middle'
        paintOrder='stroke'
        strokeWidth={3}
        className='fill-ink-2 stroke-panel text-table font-semibold'
      >
        {column > 90 ? `하한율 ${note}` : note}
      </text>
    )
  );
});

function nearest(drawn: DrawnDots | null, x: number, y: number): CrowdDot | null {
  if (drawn === null) return null;
  let best: CrowdDot | null = null;
  let reach = REACH;
  for (const dot of drawn.dots) {
    const away = Math.hypot(dot.x - x / drawn.unit, dot.y - y / drawn.unit);
    if (away < reach) {
      reach = away;
      best = dot;
    }
  }
  return best;
}
