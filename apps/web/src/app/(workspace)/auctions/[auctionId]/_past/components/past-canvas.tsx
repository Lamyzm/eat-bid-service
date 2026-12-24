/**
 * @module 책임: 펼친 지난 낙찰의 가운데 그림을 그린다 — 지역 낙찰 띠, 참여 업체의 점, 다른 내 사업장, 켠 줄의 점과 선. 공고 비교에서는 업체 점을 짚으면 등수와 값이
 * 뜨고 누르면 그 업체의 줄을 켠다.
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';

import {
  BoardPlot,
  type PlotBox
} from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { crowdPath, crowdSwarm, type CrowdDot } from '../utils/past-crowd';
import type { PastLine } from '../utils/past-lines';
import { pastPlot } from '../utils/past-plot';
import { PAST_PLOT_HEIGHT, pastScale } from '../utils/past-scale';
import { DotTip } from './dot-tip';
import { GroupDots, RegionBands, Swarm } from './past-layers';
import { PastPlotLayers } from './past-plot';

/** 짚은 자리에서 이 안의 가장 가까운 점을 고른다. */
const REACH = 15;

export interface PastPicture {
  readonly rounds: readonly Round[];
  readonly lines: readonly PastLine[];
  readonly active: number;
  readonly compare: boolean;
  readonly offset: boolean;
  readonly joined: boolean;
}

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
  const { rounds, lines, active, compare, offset, joined } = picture;
  const isOn = (key: string) => lines.some((line) => line.key === key && line.on);
  const crowd = isOn('crowd');
  const scale = useMemo(
    () => pastScale({ rounds, height, offset, wide: compare }),
    [rounds, height, offset, compare]
  );
  const plot = pastPlot({
    width,
    scale,
    rounds,
    active,
    joined,
    wide: compare,
    floor: isOn('floor'),
    series: lines.filter(({ kind, on }) => kind === 'value' && on)
  });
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
      <PastPlotLayers
        plot={plot}
        ticks={scale.ticks}
        width={width}
        height={height}
        active={active}
        band={null}
        zero={offset}
        under={
          <>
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
          </>
        }
        over={
          group === undefined ? null : (
            <GroupDots
              rounds={rounds}
              parties={group.parties ?? []}
              column={column}
              scale={scale}
            />
          )
        }
      />
      {plot.columns.map(({ round, x, floorY, note }) =>
        note === null ||
        (floorY === null && !lines.some(({ key, on }) => key === 'floor' && on)) ? null : (
          <text
            key={round.auctionId}
            x={x}
            // 하한이 축 밖이면 아래 끝의 세모 위에 적는다.
            y={floorY === null ? height - scale.bottom - 16 : floorY + 17}
            textAnchor='middle'
            paintOrder='stroke'
            strokeWidth={3}
            className='fill-ink-2 stroke-panel text-table font-semibold'
          >
            {column > 90 ? `하한율 ${note}` : note}
          </text>
        )
      )}
      {found === null || pointed === undefined ? null : (
        <DotTip dot={found} round={pointed} name={nameOf(pointed, found.party)} width={width} />
      )}
    </>
  );
}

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
