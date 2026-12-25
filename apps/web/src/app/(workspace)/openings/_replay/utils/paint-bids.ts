/**
 * @module 책임: 업체들이 넣은 값을 점으로 찍고, 하한미달을 가라앉히고, 낙찰과 eatbid 추천을 표시한다. 하루 그림의 줄에서 여는 동안에는 줄에 있던 표시가 무대의
 * 제자리로 옮겨 온다.
 */
import {
  fillDiamond,
  fillDisc,
  fillPill,
  mixColor,
  roundBox,
  strokeCircle,
  type Point
} from '@/app/(workspace)/openings/_utils/brush';
import { between, easeOut, share } from '@/app/(workspace)/openings/_utils/easing';

import { acrossOf, axisWidth, dotsWidth, heightOf, type Frame } from './frame';
import { dotRadius, recommendedAcross } from './geometry';
import type { Replay, ReplayBid } from './replay-model';
import { behindText, type ShownLabels } from './shown-labels';
import { bidAppears } from './timeline';

const POP = 260;
const RING = { time: 500, grow: 36 };
const NO_RING = { width: 0, color: '' };

interface Look {
  readonly width: number;
  readonly radius: number;
  /** 가라앉은 하한미달의 색이다. */
  readonly below: string;
  /** 이름표의 글에 닿아 거두는 정도다. */
  readonly behind: ReturnType<typeof behindText>;
}

export function paintBids(frame: Frame, labels: ShownLabels): void {
  const { context, unit, colors, geometry, replay, shot, opening } = frame;
  const { plot } = geometry;
  const width = dotsWidth(frame);
  const look: Look = {
    width,
    radius: dotRadius(replay.bids.length, width, unit),
    below: mixColor(colors.above, colors.below, shot.sunk),
    behind: behindText(labels, unit)
  };
  context.save();
  if (opening === null) {
    // 넓힌 동안 그림 밖으로 나간 점이 큰 글씨나 번호 칸을 덮지 않게 한다.
    context.beginPath();
    context.rect(
      plot.x - 16 * unit,
      plot.y - 20 * unit,
      axisWidth(frame) + 34 * unit,
      plot.height + 40 * unit
    );
    context.clip();
  }
  for (const bid of inPaintOrder(replay)) paintBid(frame, look, bid);
  paintRecommended(frame);
  context.restore();
}

/** 낙찰과 내 값이 다른 점에 덮이지 않게 나중에 그린다. */
function inPaintOrder({ bids, winner, mine }: Replay): readonly ReplayBid[] {
  const own = bids.filter((bid) => bid.mine && bid !== mine?.top);
  return [
    ...bids.filter((bid) => !bid.mine && !bid.awarded),
    ...(winner === null || winner.mine ? [] : [winner]),
    ...own,
    ...(mine === null ? [] : [mine.top])
  ];
}

function paintBid(frame: Frame, look: Look, bid: ReplayBid): void {
  const { context, unit, colors, replay, shot, timeline, opening, pickedId, appeared } = frame;
  const since = shot.time - bidAppears(timeline, replay.bids.length, bid.turn);
  if (since < 0 && opening === null) return;
  const at = placeOf(frame, look, bid);
  if (at === null) return;
  // 처음부터 재생하려고 여는 동안에는 줄에 있던 점이 옅어지며 사라진다.
  const shown = since < 0 ? 1 - (opening?.mix ?? 1) : share(since / 60 + 0.2);
  context.globalAlpha = shown * (bid.mine ? 1 : 0.95);
  const awarded = bid.awarded && shot.time >= timeline.awardRing;
  const top = bid === replay.mine?.top;
  if (awarded) paintAward(frame, look, bid, at);
  else if (top)
    fillDisc(
      context,
      { ...at, radius: Math.max(look.radius + 1.5 * unit, 7 * unit) },
      colors.mine,
      { width: 2 * unit, color: colors.ground }
    );
  else if (bid.mine && bid.withdrawn)
    strokeCircle(
      context,
      { ...at, radius: Math.max(look.radius, 5 * unit) },
      { width: 2 * unit, color: colors.mine }
    );
  else if (bid.mine)
    fillDisc(context, { ...at, radius: Math.max(look.radius, 5 * unit) }, colors.mine, {
      width: 1.5 * unit,
      color: colors.ground
    });
  else {
    if (pickedId !== bid.id) context.globalAlpha *= 1 - look.behind({ ...at, radius: look.radius });
    paintOther(frame, look, bid, { ...at, pop: since < 0 ? 1 : easeOut(share(since / POP)) });
  }
  if (pickedId !== bid.id) return;
  context.globalAlpha = appeared;
  strokeCircle(
    context,
    { ...at, radius: (awarded ? 12 * unit : top ? 9.5 * unit : look.radius) + 5 * unit },
    { width: 2.2 * unit, color: colors.ink }
  );
}

/** 그림 밖으로 나간 점은 null이다. */
function placeOf(frame: Frame, { width }: Look, { turn, rate }: ReplayBid): Point | null {
  const { unit, geometry, replay, opening } = frame;
  const x = acrossOf(frame, width, turn);
  const y = heightOf(frame, rate.percent);
  if (opening !== null) {
    const { mix, lane, day } = opening;
    return day === null
      ? { x, y: between(lane.y + lane.height / 2, y, mix) }
      : {
          x: between(day.acrossOf(turn, replay.bids.length), x, mix),
          y: between(day.heightOf(rate.percent), y, mix)
        };
  }
  const { plot } = geometry;
  const outside = y < plot.y - 24 * unit || y > plot.y + plot.height + 24 * unit;
  return outside ? null : { x, y };
}

function paintOther(
  { context, unit, colors, opening }: Frame,
  look: Look,
  { belowFloor, withdrawn }: ReplayBid,
  { x, y, pop }: Point & { readonly pop: number }
): void {
  const color = belowFloor ? look.below : colors.above;
  const radius = look.radius * between(2, 1, pop);
  if (withdrawn) {
    strokeCircle(
      context,
      { x, y, radius: Math.max(2.2 * unit, radius - 0.8 * unit) },
      { width: 1.5 * unit, color }
    );
    return;
  }
  const mark = opening?.day?.mark;
  if (opening === null || mark === undefined) {
    fillDisc(context, { x, y, radius }, color, NO_RING);
    return;
  }
  const width = between(mark.width, 2 * radius, opening.mix);
  const height = between(mark.height, 2 * radius, opening.mix);
  roundBox(context, {
    x: x - width / 2,
    y: y - height / 2,
    width,
    height,
    radius: Math.min(width, height) / 2
  });
  context.fillStyle = color;
  context.fill();
}

/** 점이 노란 막대로 넓어지고 둘레에 고리가 한 번 퍼진다. 내가 받았으면 막대 밑에 내 동그라미가 남는다. */
function paintAward(
  { context, unit, colors, shot, timeline }: Frame,
  { radius }: Look,
  { mine }: ReplayBid,
  at: Point
): void {
  const passed = share((shot.time - timeline.awardRing) / RING.time);
  const grown = easeOut(passed);
  const edge = { width: 2 * unit, color: colors.ground };
  if (mine)
    fillDisc(
      context,
      { ...at, radius: between(radius + 2 * unit, 11 * unit, grown) },
      colors.mine,
      edge
    );
  const bar = {
    ...at,
    width: between(2 * radius, (mine ? 24 : 22) * unit, grown),
    height: between(2 * radius, 8 * unit, grown)
  };
  if (!mine)
    fillPill(
      context,
      { ...bar, width: bar.width + 2 * edge.width, height: bar.height + 2 * edge.width },
      edge.color
    );
  fillPill(context, bar, colors.award);
  if (passed >= 1) return;
  context.globalAlpha = 1 - passed;
  strokeCircle(
    context,
    { ...at, radius: radius + RING.grow * unit * grown },
    { width: 3 * unit, color: colors.award }
  );
}

function paintRecommended(frame: Frame): void {
  const { context, unit, colors, geometry, replay, shot, timeline, opening } = frame;
  const { recommended, winner } = replay;
  if (recommended === null || winner === null) return;
  const shown = share((shot.time - timeline.pullBack - 100) / 600);
  if (shown <= 0) return;
  const at = {
    x: recommendedAcross(geometry),
    y: heightOf(frame, recommended.percent)
  };
  const day = opening?.day ?? null;
  const place =
    opening === null || day === null
      ? at
      : {
          x: between(opening.lane.x + opening.lane.width / 2, at.x, opening.mix),
          y: between(day.heightOf(recommended.percent), at.y, opening.mix)
        };
  context.globalAlpha = opening === null || day !== null ? shown : shown * opening.mix;
  fillDiamond(context, { ...place, radius: 9.5 * unit }, colors.recommended, {
    width: 2 * unit,
    color: colors.ground
  });
}
