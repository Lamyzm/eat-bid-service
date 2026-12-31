/** @module 책임: 하한선이 시작되는 왼쪽에 예정가격과 하한율을 적어, 하한이 두 값의 곱이라는 것을 보인다. 후보 금액이 없는 공고는 결과 장면까지 남긴다. */
import { textWidth, writeText } from '@/app/(workspace)/openings/_utils/brush';
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';

import { floorRest, heightOf, type Frame } from './frame';
import { drawTextX } from './paint-draw';
import { wonText } from './won';

/** 후보 금액이 없으면 번호 칸 자리에 이 글만 있다. */
export const PLANNED_LEFT = 24;

export function paintPlanned(frame: Frame): void {
  const { context, shot, appeared, replay } = frame;
  if (replay.draw === null) {
    context.globalAlpha = shot.planned * appeared;
    if (shot.planned > 0) paintColumn(frame);
    return;
  }
  const alpha = shot.planned * (1 - shot.drawGone) * appeared;
  if (alpha <= 0) return;
  context.globalAlpha = alpha;
  paintGathered(frame);
}

/** 번호가 모인 자리 바로 아래다. 무대 아래에 자리가 없으면 위에 적는다. */
function paintGathered(frame: Frame): void {
  const { context, unit, colors, font, geometry, replay } = frame;
  const x = drawTextX(frame);
  const floor = floorRest(frame);
  const fitsUnder = floor + 64 * unit <= geometry.height - 20 * unit;
  const y = fitsUnder ? floor + 28 * unit : floor - 62 * unit;
  const amount = wonText(replay.planned);
  const large = font(800, 18);
  writeText(context, '예정가격', { x, y }, { font: font(600, 14), color: colors.soft });
  writeText(context, amount, { x, y: y + 21 * unit }, { font: large, color: colors.ink });
  writeText(
    context,
    timesOf(frame),
    { x: x + textWidth(context, amount, large) + 9 * unit, y: y + 21 * unit },
    { font: font(700, 16), color: colors.soft }
  );
}

function paintColumn(frame: Frame): void {
  const { context, unit, colors, font, geometry, replay, shot } = frame;
  const { plot } = geometry;
  const x = PLANNED_LEFT * unit;
  // 넓히는 동안 하한선을 따라 그림 밖으로 나가지 않게 가운데로 옮긴다.
  const middle = between(
    heightOf(frame, replay.floor.rate.percent),
    plot.y + plot.height / 2,
    shot.zoom
  );
  const y = clampTo(middle, plot.y + 30 * unit, plot.y + plot.height - 30 * unit);
  const line = (text: string, down: number, face: string, color: string) =>
    writeText(context, text, { x, y: y + down * unit }, { font: face, color });
  line('예정가격', -36, font(600, 14), colors.soft);
  line(wonText(replay.planned), -15, font(800, 18), colors.ink);
  line(timesOf(frame), 15, font(700, 16), colors.soft);
}

const timesOf = ({ replay }: Frame): string => `× ${replay.floor.times}`;
