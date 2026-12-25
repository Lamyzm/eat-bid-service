/**
 * @module 책임: 장면마다 어느 점에 무엇이라고 적을지 정하고 자리를 잡는다. 재생하는 동안, 낙찰을 넓힌 장면, 결과 장면의 셋이고 장면마다 한 번만 놓는다. 그
 * 사이에는 이름표가 자리를 옮기지 않는다(PDR-0040 결정 9).
 */
import { pointsApart } from '@/app/(workspace)/openings/_utils/base-percent';
import type { FontOf } from '@/app/(workspace)/openings/_utils/brush';

import { heightIn, restDotsWidth } from './frame';
import { recommendedAcross, windowAt, type Geometry } from './geometry';
import { arrange, type Wanted } from './label-arrange';
import {
  floorLabelOf,
  gapLabel,
  lineMaker,
  type Label,
  type LabelKey,
  type LineMaker,
  type Measure
} from './label-parts';
import type { Anchor, Ground, Obstacle } from './label-place';
import type { Replay, ReplayBid } from './replay-model';

export type LabelScene = 'playing' | 'zoomed' | 'result';
/** 결과 장면에서 내 값과 낙찰(하한미달이면 하한선)을 잇는 세로선이다. */
export interface GapLine {
  readonly x: number;
  readonly from: number;
  readonly to: number;
  /** 선 곁에 적는 차이다. 곁에 적으면 낙찰이 설 자리가 없을 때는 내 값의 이름표에 적고 여기는 null이다. */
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
/** 차이는 되도록 세로선 곁에 적는다. */
const TOLD_IN_LABEL = 100;

export function labelsOf(input: LabelInput): SceneLabels {
  const { scene, geometry, replay } = input;
  const { unit, plot, restWidth } = geometry;
  const view = viewOf(input);
  const points = pointsAndFloor(input, view);
  // 결과를 아는 장면에서는 하한의 금액을 뺀다.
  const floor = floorLabelOf(input, view.line, view.floorAt, scene === 'playing', points);
  const ground: Omit<Ground, 'obstacles'> = {
    bounds: {
      x: plot.x,
      y: plot.y - 14 * unit,
      width: scene === 'result' ? restWidth + 6 * unit : plot.width + 8 * unit,
      height: plot.height + 24 * unit
    },
    dots: replay.bids.flatMap((bid) => {
      const at = view.y(bid.rate.percent);
      return view.visible(at) ? [[view.x(bid), at] as const] : [];
    }),
    unit
  };
  const [first, ...others] = tellings(input, view, points).map(({ gap, note }, index) => {
    const obstacles = [floor, ...points, ...gapObstacles(gap, unit)];
    const { labels, cost } = arrange(wantedIn(input, view, note), { ...ground, obstacles });
    return {
      cost: cost + index * TOLD_IN_LABEL,
      scene: { floor, labels, gap, ground: { ...ground, obstacles: [...obstacles, ...labels] } }
    };
  });
  return others.reduce((best, next) => (next.cost < best.cost ? next : best), first).scene;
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
  return arrange([wanted], { ...ground, dots: [] }).labels[0] ?? null;
}

/** 이름표가 하한선의 제 쪽을 벗어나지 않게 한다. */
const besideFloor = (below: boolean, floorAt: number, unit: number): Pick<Anchor, 'within'> => ({
  within: below ? { below: floorAt + 4 * unit } : { above: floorAt - 3 * unit }
});

/** 이 장면에서 값과 업체가 서는 자리다. */
interface View {
  readonly x: (bid: ReplayBid) => number;
  readonly y: (percent: number) => number;
  readonly visible: (height: number) => boolean;
  readonly floorAt: number;
  readonly side: (below: boolean) => Pick<Anchor, 'within'>;
  readonly line: LineMaker;
}

function viewOf({ scene, replay, geometry, font, measure }: LabelInput): View {
  const { unit, plot } = geometry;
  const { floor, bids } = replay;
  const window = windowAt(geometry, floor.axis, scene === 'zoomed' ? 1 : 0);
  const width = scene === 'result' ? restDotsWidth(replay, geometry, unit) : plot.width;
  const y = (percent: number) => heightIn(geometry, floor.axis, window, percent);
  const floorAt = y(floor.rate.percent);
  return {
    x: ({ turn }) => plot.x + ((turn + 0.5) / bids.length) * width,
    y,
    visible: (height) => height >= plot.y - 2 && height <= plot.y + plot.height + 2,
    floorAt,
    side: (below) => besideFloor(below, floorAt, unit),
    line: lineMaker(font, measure, unit)
  };
}

const lostOf = ({ mine }: Replay): ReplayBid | null =>
  mine === null || mine.top.awarded ? null : mine.top;

interface Telling {
  readonly gap: GapLine | null;
  /** 내 값의 이름표 둘째 줄에 적는 차이다. */
  readonly note: string | null;
}

/** 내 값과 낙찰의 차이를 적는 방법이다. 선 곁에도, 내 값의 이름표에도 적을 수 있으면 둘을 견준다. */
function tellings(
  { scene, replay, geometry }: LabelInput,
  { x, y, visible, floorAt, line }: View,
  points: readonly Obstacle[]
): readonly [Telling, ...Telling[]] {
  const { winner } = replay;
  const lost = lostOf(replay);
  if (scene !== 'result' || winner === null || lost === null || !visible(y(lost.rate.percent)))
    return [{ gap: null, note: null }];
  // 차이는 큰 글씨가 원으로 말하므로 그림에서는 눈금과 같은 %p로 적는다.
  const told = lost.belowFloor ? null : pointsApart(lost.rate, winner.rate);
  const at = { x: x(lost), y: y(lost.rate.percent) };
  const to = lost.belowFloor ? floorAt : y(winner.rate.percent);
  if (Math.abs(at.y - to) < LEAST_LINE * geometry.unit || isSameWon(lost, winner))
    return [{ gap: null, note: told }];
  const gap = { x: at.x, from: at.y, to, label: null };
  if (told === null) return [{ gap, note: null }];
  const inLabel = { gap, note: told };
  const label = gapLabel(line.note(told), at, to, geometry, points);
  return label === null ? [inLabel] : [{ gap: { ...gap, label }, note: null }, inLabel];
}

function gapObstacles(gap: GapLine | null, unit: number): readonly Obstacle[] {
  if (gap === null) return [];
  const { x, from, to, label } = gap;
  const line: Obstacle = {
    x: x - 2 * unit,
    y: Math.min(from, to),
    width: 4 * unit,
    height: Math.abs(from - to),
    isLine: true
  };
  return label === null ? [line] : [line, label];
}

/** 이름표가 덮으면 안 되는 하한선과 주요 점이다. */
function pointsAndFloor(
  { scene, replay, geometry }: LabelInput,
  { x, y, visible, floorAt }: View
): readonly Obstacle[] {
  const { unit, plot } = geometry;
  const { winner, runnerUp, mine, recommended, bids } = replay;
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
  const bidPoint = (key: LabelKey, bid: ReplayBid) => point(key, x(bid), y(bid.rate.percent));
  // 내가 2위면 그 점의 이름표는 `runner-up`이다. 열쇠가 다르면 제 점을 남의 점으로 보고 피한다.
  const isNext = (bid: ReplayBid) => scene === 'zoomed' && bid === runnerUp?.bid;
  return [
    {
      x: plot.x - 6 * unit,
      y: floorAt - unit,
      width: plot.width + 20 * unit,
      height: 2 * unit,
      isLine: true
    },
    ...bids.flatMap((bid) =>
      bid.mine && !bid.awarded && !isNext(bid)
        ? bidPoint(bid === mine?.top ? 'mine' : 'picked', bid)
        : []
    ),
    ...(scene !== 'playing' && winner !== null ? bidPoint('award', winner) : []),
    ...bids.filter(isNext).flatMap((bid) => bidPoint('runner-up', bid)),
    ...(scene === 'result' && recommended !== null
      ? point('recommended', recommendedAcross(geometry), y(recommended.percent))
      : [])
  ];
}

/** 이 장면에 적을 이름표다. */
function wantedIn(
  { scene, replay, geometry }: LabelInput,
  { x, y, visible, side, line }: View,
  note: string | null
): readonly Wanted[] {
  const { unit } = geometry;
  const { floor, winner, runnerUp, recommended } = replay;
  const lost = lostOf(replay);
  const at = (bid: ReplayBid) => ({ x: x(bid), y: y(bid.rate.percent) });
  const wanted: Wanted[] = [];
  if (scene !== 'playing' && winner !== null)
    wanted.push({
      key: 'award',
      ...at(winner),
      radius: 12 * unit,
      prefers: 'above',
      ...side(winner.belowFloor),
      tone: 'award',
      lines: [line.pair(winner.firm, winner.rate.text)],
      shorter: [[line.pair('낙찰', winner.rate.text)]]
    });
  const next = scene === 'zoomed' ? runnerUp : null;
  if (next !== null && visible(y(next.bid.rate.percent)))
    wanted.push({
      key: 'runner-up',
      ...at(next.bid),
      radius: 8 * unit,
      prefers: 'above',
      ...side(false),
      tone: next.bid.mine ? 'mine' : 'ink',
      lines: [line.pair(`${next.place} ${next.bid.firm}`, next.bid.rate.text)],
      shorter: [[line.pair(next.place, next.bid.rate.text)]]
    });
  if (lost !== null && visible(y(lost.rate.percent)) && lost !== next?.bid) {
    const value = line.pair(lost.firm, lost.rate.text);
    wanted.push({
      key: 'mine',
      ...at(lost),
      radius: 10 * unit,
      prefers: lost.belowFloor ? 'below' : 'above',
      ...side(lost.belowFloor),
      tone: 'mine',
      lines: note === null ? [value] : [value, line.note(note)],
      shorter: [...(note === null ? [] : [[value]]), [line.pair('내 값', lost.rate.text)]]
    });
  }
  if (scene === 'result' && recommended !== null) {
    const value = line.pair('eatbid 추천', recommended.text);
    wanted.push({
      key: 'recommended',
      x: recommendedAcross(geometry),
      y: y(recommended.percent),
      radius: 10 * unit,
      leftFirst: true,
      ...side(recommended.percent < floor.rate.percent),
      tone: 'recommended',
      lines: recommended.wins ? [value, line.note('이 값이면 낙찰')] : [value],
      shorter: recommended.wins ? [[value]] : [],
      isSpare: true
    });
  }
  return wanted;
}

const isSameWon = (left: ReplayBid, right: ReplayBid): boolean =>
  left.won !== null && left.won === right.won;
