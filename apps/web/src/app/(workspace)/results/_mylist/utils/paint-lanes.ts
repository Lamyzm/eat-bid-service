/** @module 책임: 접은 줄마다 눈금선, 넣었으면 낙찰인 구간, 하한 선, 떠난 자리와 점을 canvas에 그린다. 상태가 없고, 받은 점과 크기만으로 그린다. */
import type { Canvas } from '@/app/(workspace)/results/_utils/canvas';
import type { DotLook, MovingDot } from './moving-dots';
import { LANE_TICKS, laneY, levelOf } from './value-lanes';

export interface LanePicture {
  readonly perLane: number;
  readonly lanes: number;
  readonly notices: readonly { readonly winGap: number; readonly mine: { readonly gap: number } }[];
}

export function paintLanes(
  { context, width, height, rem, color }: Canvas,
  { perLane, lanes, notices }: LanePicture,
  dots: readonly MovingDot[]
): void {
  const laneHeight = height / lanes;
  const slot = width / perLane;
  const x = (index: number) => ((index % perLane) + 0.5) * slot;
  const y = (index: number, level: number) =>
    (Math.floor(index / perLane) + laneY(level)) * laneHeight;
  const radius = Math.min(0.34 * rem, slot * 0.4);
  const wonRadius = Math.min(0.47 * rem, radius + 0.16 * rem);

  context.clearRect(0, 0, width, height);
  context.strokeStyle = color('--eb-line');
  context.lineWidth = 1;
  context.beginPath();
  for (let lane = 0; lane < lanes; lane += 1)
    for (const { gap } of LANE_TICKS) {
      if (gap === 0) continue;
      const at = Math.round(y(lane * perLane, levelOf(gap))) + 0.5;
      context.moveTo(0, at);
      context.lineTo(width, at);
    }
  context.stroke();

  context.fillStyle = color('--eb-tile-amber-mark');
  notices.forEach(({ winGap }, index) => {
    const top = y(index, levelOf(winGap));
    context.fillRect(x(index) - slot * 0.36, top, slot * 0.72, y(index, 0) - top);
  });

  context.fillStyle = color('--eb-ink-1');
  for (let lane = 0; lane < lanes; lane += 1)
    context.fillRect(0, y(lane * perLane, 0) - 1, width, 2);

  context.strokeStyle = color('--eb-tile-blue-past');
  context.lineWidth = 1.2;
  dots.forEach(({ trace }, index) => {
    const own = notices[index];
    if (trace === 0 || own === undefined) return;
    context.globalAlpha = trace;
    context.beginPath();
    context.arc(x(index), y(index, levelOf(own.mine.gap)), radius * 0.75, 0, 2 * Math.PI);
    context.stroke();
  });
  context.globalAlpha = 1;

  const fill: Readonly<Record<DotLook, string>> = {
    won: color('--eb-tile-won'),
    mine: color('--eb-brand'),
    replay: color('--eb-eatbid'),
    'below-floor': color('--eb-ink-3')
  };
  const sizeOf = (look: DotLook) => (look === 'won' ? wonRadius : radius);
  const disc = (index: number, level: number, size: number, style: string) => {
    context.fillStyle = style;
    context.beginPath();
    context.arc(x(index), y(index, level), size, 0, 2 * Math.PI);
    context.fill();
  };
  const panel = color('--eb-panel');
  // 낙찰한 점은 드물고 찾는 것이라 맨 뒤에 그려 가려지지 않게 한다.
  for (const wins of [false, true])
    dots.forEach(({ level, from, look, blend }, index) => {
      if ((look === 'won' || (from === 'won' && blend < 1)) !== wins) return;
      const size = sizeOf(from) + (sizeOf(look) - sizeOf(from)) * blend;
      if (wins) disc(index, level, size + 1.5, panel);
      if (blend < 1) disc(index, level, size, fill[from]);
      context.globalAlpha = blend;
      disc(index, level, size, fill[look]);
      context.globalAlpha = 1;
    });
}
