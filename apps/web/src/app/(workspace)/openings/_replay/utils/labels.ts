/**
 * @module 책임: 장면마다 어느 점에 무엇이라고 적을지 정하고 자리를 잡는다. 재생하는 동안, 낙찰을 넓힌 장면, 결과 장면의 셋이고 장면마다 한 번만 놓는다. 그
 * 사이에는 이름표가 자리를 옮기지 않는다(PDR-0040 결정 9).
 */
import { pointsApart } from '@/app/(workspace)/openings/_utils/base-percent';
import type { FontOf } from '@/app/(workspace)/openings/_utils/brush';

import { heightIn, restDotsWidth } from './frame';
import { recommendedAcross, windowAt, type Geometry } from './geometry';
import {
  floorLabelOf,
  gapLabel,
  lineMaker,
  sizeOf,
  type Label,
  type LabelKey,
  type Measure
} from './label-parts';
import { spotFor, type Anchor, type Ground, type Obstacle } from './label-place';
import type { Replay, ReplayBid } from './replay-model';

export type LabelScene = 'playing' | 'zoomed' | 'result';
/** 결과 장면에서 내 값과 낙찰(하한미달이면 하한선)을 잇는 세로선이다. */
export interface GapLine {
  readonly x: number;
  readonly from: number;
  readonly to: number;
  readonly label: Label | null;
}

export interface SceneLabels {
  readonly floor: Label;
  readonly labels: readonly Label[];
  readonly gap: GapLine | null;
  /** 명단에서 고른 업체의 이름표를 나중에 끼울 때 쓴다. */
  readonly ground: Ground;
}

export interface LabelInput {
  readonly scene: LabelScene;
  readonly replay: Replay;
  readonly geometry: Geometry;
  readonly font: FontOf;
  readonly measure: Measure;
}

/** 이보다 가까우면 세로선을 긋지 않고 이름표에 차이를 적는다. */
const LEAST_LINE = 18;
const POINT = 8;

export function labelsOf(input: LabelInput): SceneLabels {
  const { scene, replay, geometry, font, measure } = input;
  const { unit, plot, restWidth } = geometry;
  const { floor, winner, runnerUp, mine, recommended, bids } = replay;
  const inResult = scene === 'result';
  const window = windowAt(geometry, floor.axis, scene === 'zoomed' ? 1 : 0);
  const width = inResult ? restDotsWidth(replay, geometry, unit) : plot.width;
  const y = (percent: number) => heightIn(geometry, floor.axis, window, percent);
  const x = ({ turn }: ReplayBid) => plot.x + ((turn + 0.5) / bids.length) * width;
  const visible = (at: number) => at >= plot.y - 2 && at <= plot.y + plot.height + 2;
  const line = lineMaker(font, measure, unit);
  const floorAt = y(floor.rate.percent);
  const side = (below: boolean) => besideFloor(below, floorAt, unit);

  // 결과를 아는 장면에서는 하한의 금액을 뺀다.
  const floorLabel = floorLabelOf(input, line, floorAt, scene === 'playing');
  const top = mine?.top ?? null;
  const lost = top !== null && !top.awarded ? top : null;
  const recommendedAt = recommendedAcross(geometry);
  const point = (key: LabelKey, at: number, height: number): readonly Obstacle[] =>
    visible(height)
      ? [
          {
            x: at - POINT * unit,
            y: height - POINT * unit,
            width: 2 * POINT * unit,
            height: 2 * POINT * unit,
            pointOf: key
          }
        ]
      : [];
  const obstacles: Obstacle[] = [
    floorLabel,
    {
      x: plot.x - 6 * unit,
      y: floorAt - unit,
      width: plot.width + 20 * unit,
      height: 2 * unit,
      isLine: true
    },
    ...bids.flatMap((bid) =>
      bid.mine && !bid.awarded
        ? point(bid === top ? 'mine' : 'picked', x(bid), y(bid.rate.percent))
        : []
    ),
    ...(scene !== 'playing' && winner !== null
      ? point('award', x(winner), y(winner.rate.percent))
      : []),
    ...(scene === 'zoomed' && runnerUp !== null && !runnerUp.bid.mine
      ? point('runner-up', x(runnerUp.bid), y(runnerUp.bid.rate.percent))
      : []),
    ...(inResult && recommended !== null
      ? point('recommended', recommendedAt, y(recommended.percent))
      : [])
  ];

  const wanted: Wanted[] = [];
  if (scene !== 'playing' && winner !== null)
    wanted.push({
      key: 'award',
      x: x(winner),
      y: y(winner.rate.percent),
      radius: 12 * unit,
      prefers: 'above',
      ...side(winner.belowFloor),
      tone: 'award',
      lines: [line.pair(winner.firm, winner.rate.text)]
    });
  if (scene === 'zoomed' && runnerUp !== null && visible(y(runnerUp.bid.rate.percent))) {
    const { bid, place } = runnerUp;
    wanted.push({
      key: 'runner-up',
      x: x(bid),
      y: y(bid.rate.percent),
      radius: 8 * unit,
      prefers: 'above',
      ...side(false),
      tone: bid.mine ? 'mine' : 'ink',
      lines: [line.pair(`${place} ${bid.firm}`, bid.rate.text)]
    });
  }
  let gap: GapLine | null = null;
  const toldAsRunnerUp = scene === 'zoomed' && lost !== null && lost === runnerUp?.bid;
  if (lost !== null && visible(y(lost.rate.percent)) && !toldAsRunnerUp) {
    const at = { x: x(lost), y: y(lost.rate.percent) };
    const lines = [line.pair(lost.firm, lost.rate.text)];
    if (inResult && winner !== null) {
      // 차이는 큰 글씨가 원으로 말하므로 그림에서는 눈금과 같은 %p로 적는다.
      const told = lost.belowFloor ? null : pointsApart(lost.rate, winner.rate);
      const to = lost.belowFloor ? floorAt : y(winner.rate.percent);
      if (Math.abs(at.y - to) >= LEAST_LINE * unit && !isSameWon(lost, winner)) {
        const label = told === null ? null : gapLabel(line.note(told), at, to, geometry);
        gap = { x: at.x, from: at.y, to, label };
        obstacles.push({
          x: at.x - 2 * unit,
          y: Math.min(at.y, to),
          width: 4 * unit,
          height: Math.abs(at.y - to),
          isLine: true
        });
        if (label !== null) obstacles.push(label);
      } else if (told !== null) lines.push(line.note(told));
    }
    wanted.push({
      key: 'mine',
      ...at,
      radius: 10 * unit,
      prefers: lost.belowFloor ? 'below' : 'above',
      ...side(lost.belowFloor),
      tone: 'mine',
      lines,
      shorter: lines.slice(0, 1)
    });
  }
  if (inResult && recommended !== null) {
    const value = line.pair('eatbid 추천', recommended.text);
    wanted.push({
      key: 'recommended',
      x: recommendedAt,
      y: y(recommended.percent),
      radius: 10 * unit,
      leftFirst: true,
      ...side(recommended.percent < floor.rate.percent),
      tone: 'recommended',
      lines: recommended.wins ? [value, line.note('이 값이면 낙찰')] : [value],
      shorter: [value],
      isSpare: true
    });
  }

  const ground: Ground = {
    bounds: {
      x: plot.x,
      y: plot.y - 14 * unit,
      width: inResult ? restWidth + 6 * unit : plot.width + 8 * unit,
      height: plot.height + 24 * unit
    },
    obstacles,
    dots: bids.flatMap((bid) => {
      const at = y(bid.rate.percent);
      return visible(at) ? [[x(bid), at] as const] : [];
    }),
    unit
  };
  const labels = place(wanted, ground);
  return {
    floor: floorLabel,
    labels,
    gap,
    ground: { ...ground, obstacles: [...obstacles, ...labels] }
  };
}

/** 명단에서 고른 업체의 이름표다. 이미 놓은 이름표를 피해 선다. */
export function pickedLabel(
  bid: ReplayBid,
  at: { readonly x: number; readonly y: number; readonly radius: number },
  /** 하한선이 보이는 장면에서만 하한선의 제 쪽에 세운다. */
  floorAt: number | null,
  { ground }: SceneLabels,
  { font, measure }: Pick<LabelInput, 'font' | 'measure'>
): Label | null {
  const { unit } = ground;
  const wanted: Wanted = {
    key: 'picked',
    ...at,
    ...(floorAt === null ? {} : besideFloor(bid.belowFloor, floorAt, unit)),
    tone: bid.mine ? 'mine' : 'ink',
    lines: [lineMaker(font, measure, unit).pair(bid.firm, bid.rate.text)]
  };
  return place([wanted], { ...ground, dots: [] })[0] ?? null;
}

/** 이름표가 하한선의 제 쪽을 벗어나지 않게 한다. */
const besideFloor = (below: boolean, floorAt: number, unit: number): Pick<Anchor, 'within'> => ({
  within: below ? { below: floorAt + 4 * unit } : { above: floorAt - 3 * unit }
});

interface Wanted
  extends Omit<Anchor, 'key' | 'width' | 'height'>, Pick<Label, 'key' | 'tone' | 'lines'> {
  /** 다른 이름표를 덮게 되면 이만큼만 적는다. */
  readonly shorter?: Label['lines'];
  /** 줄여도 덮으면 적지 않는다. 같은 값이 명단에 있다. */
  readonly isSpare?: true;
}

/** 앞의 것부터 차례로 세운다. 뒤의 것이 앞의 것을 피한다. */
function place(wanted: readonly Wanted[], ground: Ground): readonly Label[] {
  const labels: Label[] = [];
  for (const label of wanted) {
    const others = { ...ground, obstacles: [...ground.obstacles, ...labels] };
    const spotOf = (lines: Label['lines']) => ({
      lines,
      ...spotFor({ ...label, ...sizeOf(lines) }, others)
    });
    const full = spotOf(label.lines);
    const made = full.covers && label.shorter !== undefined ? spotOf(label.shorter) : full;
    if (made.covers && label.isSpare === true) continue;
    const { key, tone, x, y, radius, leftFirst = false } = label;
    labels.push({
      ...made.rect,
      key,
      tone,
      lines: made.lines,
      alignRight: leftFirst,
      from: { x, y, radius }
    });
  }
  return labels;
}

const isSameWon = (left: ReplayBid, right: ReplayBid): boolean =>
  left.won !== null && left.won === right.won;
