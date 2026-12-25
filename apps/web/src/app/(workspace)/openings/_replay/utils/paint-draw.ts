/**
 * @module 책임: 왼쪽 번호 칸을 그린다. 업체들이 고른 번호를 세는 막대, 뽑힌 번호가 밝아지고 하한선 쪽으로 모이는 움직임, 결과 장면의 모습까지다. 어느 번호가
 * 뽑혔는지는 재료가 정한다.
 */
import {
  fillDisc,
  mixColor,
  roundBox,
  textWidth,
  writeText
} from '@/app/(workspace)/openings/_utils/brush';
import { between, clampTo, easeInOut, share } from '@/app/(workspace)/openings/_utils/easing';

import { floorRest, type Frame } from './frame';
import { BALL_LEAD, BALL_STEP } from './headline';
import type { Ball, ReplayDraw } from './replay-draw';
import { placedBids } from './timeline';
import { wonText } from './won';

/** 번호가 이보다 적어도 칸의 간격은 같게 둔다. */
const LEAST_ROWS = 15;
export const DRAW_LEFT = 34;
const TITLE_Y = 30;
const GATHER = 78;
const LIT = 220;
const POP = { time: 320, grow: 0.35 };
const MOVE = { step: 90, time: 630 };
const NO_RING = { width: 0, color: '' };

interface Column {
  readonly rowHeight: number;
  readonly radius: number;
  readonly ballX: number;
  readonly barX: number;
  readonly barWidth: number;
  /** 번호마다 지금까지 고른 업체의 수다. */
  readonly counts: readonly number[];
  readonly most: number;
  /** 뽑히지 않은 번호가 흐려진 정도다. */
  readonly dimmed: number;
  /** 번호가 모이는 동안 나머지가 지워지고 남은 정도다. */
  readonly remains: number;
  /** 결과 장면으로 돌아왔다. */
  readonly rests: boolean;
}

export const drawTextX = ({ geometry, replay: { draw }, unit }: Frame): number =>
  DRAW_LEFT * unit - ballRadius(geometry.plot.height, draw?.balls.length ?? 0, unit);

const rowHeightOf = (plotHeight: number, count: number, unit: number): number =>
  (plotHeight + 24 * unit) / Math.max(LEAST_ROWS, count);

const ballRadius = (plotHeight: number, count: number, unit: number): number =>
  Math.min(12.5 * unit, rowHeightOf(plotHeight, count, unit) * 0.46);

export function paintDraw(frame: Frame, draw: ReplayDraw): void {
  const column = columnOf(frame, draw);
  draw.balls.forEach((ball, index) =>
    paintNumber(frame, column, ball, { index, turn: draw.drawn.indexOf(index) })
  );
  paintTitle(frame, column);
}

function columnOf(frame: Frame, draw: ReplayDraw): Column {
  const { context, unit, font, geometry, replay, timeline, shot } = frame;
  const { bids } = replay;
  const { time } = shot;
  const count = draw.balls.length;
  const radius = ballRadius(geometry.plot.height, count, unit);
  const ballX = DRAW_LEFT * unit;
  const barX = ballX + radius + 8 * unit;
  const placed = placedBids(timeline, bids.length, time);
  const tally = (upTo: number) => {
    const counts = draw.balls.map(() => 0);
    for (const { picks } of bids.slice(0, upTo))
      for (const pick of picks) counts[pick] = (counts[pick] ?? 0) + 1;
    return counts;
  };
  const most = Math.max(1, ...tally(bids.length));
  const rests = shot.drawBack > 0;
  // 뽑힌 번호의 금액이 막대 옆에 들어갈 만큼 막대를 줄인다.
  const amount = Math.max(
    ...draw.drawn.map((ball) => textWidth(context, draw.balls[ball]?.amount ?? '', font(700, 15)))
  );
  const number = textWidth(context, String(most), font(600, 15)) + 8 * unit;
  const full = geometry.drawEdge - barX - 38 * unit;
  const narrow = clampTo(
    geometry.drawEdge - barX - 16 * unit - amount - number,
    Math.min(full, 20 * unit),
    full
  );
  return {
    rowHeight: rowHeightOf(geometry.plot.height, count, unit),
    radius,
    ballX,
    barX,
    barWidth: rests
      ? full
      : between(full, narrow, easeInOut(share((time - timeline.drawStart) / 450))),
    counts: tally(placed),
    most,
    dimmed: share((time - timeline.drawStart) / 500),
    remains: 1 - share((time - timeline.drawEnd) / 300),
    rests
  };
}

function paintNumber(
  frame: Frame,
  column: Column,
  ball: Ball,
  { index, turn }: { readonly index: number; readonly turn: number }
): void {
  const { unit, geometry, timeline, shot, appeared } = frame;
  const { rests } = column;
  const { time } = shot;
  const y = geometry.plot.y - 12 * unit + column.rowHeight * (index + 0.5);
  const since = time - timeline.drawStart - BALL_LEAD - turn * BALL_STEP;
  const barShown = rests ? shot.drawBack : column.remains;
  // 결과 장면과 뽑히지 않은 번호는 제자리에 그대로 있다.
  const moves = ball.drawn && !rests;
  const lit = moves ? share(since / LIT) : Number(ball.drawn);
  const gathered = moves
    ? easeInOut(share((time - timeline.drawEnd - turn * MOVE.step) / MOVE.time))
    : 0;
  const shown = moves ? 1 - shot.drawGone : barShown;
  if (shown <= 0) return;
  if (barShown > 0) paintBar(frame, column, { ball, index, y, lit, alpha: appeared * barShown });
  paintBall(frame, column, {
    ball,
    y,
    lit,
    gathered,
    pop: moves ? 1 + POP.grow * Math.sin(Math.PI * share(since / POP.time)) : 1,
    alpha: appeared * shown * (ball.drawn || rests ? 1 : between(1, 0.75, column.dimmed))
  });
  if (!moves || lit <= 0 || gathered >= 0.5) return;
  frame.context.globalAlpha = appeared * lit * (1 - gathered * 2);
  writeText(
    frame.context,
    ball.amount,
    { x: geometry.drawEdge - 4 * unit, y },
    { font: frame.font(700, 15), color: frame.colors.ink, align: 'right' }
  );
}

function paintBar(
  { context, unit, colors, font }: Frame,
  { rowHeight, barX, barWidth, counts, most, dimmed, rests }: Column,
  {
    ball,
    index,
    y,
    lit,
    alpha
  }: {
    readonly ball: Ball;
    readonly index: number;
    readonly y: number;
    readonly lit: number;
    readonly alpha: number;
  }
): void {
  const count = counts[index] ?? 0;
  const hot = rests ? 0 : lit;
  const faded = rests || ball.drawn ? 0 : dimmed;
  const width = count === 0 ? 0 : Math.max(3 * unit, (count / most) * barWidth);
  if (width > 0) {
    context.globalAlpha = alpha * (rests ? 0.75 : between(1, 0.5, faded));
    roundBox(context, {
      x: barX,
      y: y - rowHeight * 0.27,
      width,
      height: rowHeight * 0.54,
      radius: 4 * unit
    });
    context.fillStyle = mixColor(colors.bar, colors.barLit, hot);
    context.fill();
  }
  // 아무도 고르지 않은 번호는 뽑힌 뒤에만 0을 적는다.
  if (count === 0 && lit <= 0) return;
  context.globalAlpha = alpha * between(1, 0.6, faded);
  writeText(
    context,
    String(count),
    { x: barX + (width > 0 ? 6 * unit + width : 2 * unit), y },
    { font: font(600, 15), color: hot > 0.5 ? colors.ink : colors.soft }
  );
}

function paintBall(
  frame: Frame,
  { radius, ballX }: Column,
  {
    ball,
    y,
    lit,
    gathered,
    pop,
    alpha
  }: {
    readonly ball: Ball;
    readonly y: number;
    readonly lit: number;
    readonly gathered: number;
    readonly pop: number;
    readonly alpha: number;
  }
): void {
  const { context, unit, colors, font, geometry } = frame;
  const at = {
    x: between(ballX, geometry.drawEdge - GATHER * unit, gathered),
    y: between(y, floorRest(frame), gathered)
  };
  context.globalAlpha = alpha;
  fillDisc(
    context,
    { ...at, radius: radius * pop },
    mixColor(colors.ball, colors.ink, lit),
    NO_RING
  );
  if (gathered >= 1) return;
  context.globalAlpha = alpha * (1 - share(gathered * 1.6 - 0.6));
  writeText(
    context,
    ball.label,
    { x: at.x, y: at.y + 0.5 * unit },
    {
      font: font(700, ball.label.length > 1 ? 14 : 15),
      color: lit > 0.5 ? colors.ground : colors.ballText,
      align: 'center'
    }
  );
}

function paintTitle(frame: Frame, { remains, rests }: Column): void {
  const { context, unit, colors, font, replay, shot, appeared } = frame;
  const at = { x: drawTextX(frame), y: TITLE_Y * unit };
  if (!rests) {
    if (remains <= 0) return;
    context.globalAlpha = appeared * remains;
    writeText(context, '고른 번호', at, { font: font(700, 16), color: colors.ink });
    return;
  }
  context.globalAlpha = appeared * shot.drawBack;
  const face = font(600, 15);
  writeText(context, '예정가격', at, { font: face, color: colors.soft });
  writeText(
    context,
    wonText(replay.planned),
    { x: at.x + textWidth(context, '예정가격', face) + 8 * unit, y: at.y },
    { font: font(800, 17), color: colors.ink }
  );
}
