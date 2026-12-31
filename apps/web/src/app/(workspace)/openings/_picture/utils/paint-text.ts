/** @module 책임: 하루 그림의 글 — 상자 제목, 눈금, 하한과 낙찰, 참여 업체 수, 줄 아래의 학교 이름과 내 공고 이름 — 을 그린다. */
import { shortSchoolName } from '@/app/(workspace)/openings/_utils/school-name';
import { formatCount } from '@/shared/lib/number-format';

import { fitText, roundBox, textWidth, writeText } from '@/app/(workspace)/openings/_utils/brush';
import { AWARD_FONT, TEXT_GAP, TICK_RIGHT, TITLE_FONT, type Captions } from './captions';
import type { Box, Layout } from './layout';
import { NAME_ROWS } from './names';
import { ticksOf } from '@/app/(workspace)/openings/_utils/scale';
import { heightAt, type Stage } from './stage';

const FEW_ROWS = { school: 18, award: 35, gap: 52 };
const COUNT_ROW = 15;
/** 업체 적은 순에서 참여 업체 수를 적는 줄의 수다. */
const COUNT_MARKS = 5;

export function paintText(
  stage: Stage,
  captions: Captions,
  alpha: number,
  nearestGap: string | null
): void {
  if (alpha <= 0) return;
  const { context, layout } = stage;
  context.save();
  context.globalAlpha = alpha;
  const rates = layout.few && ratesFit(stage);
  layout.boxes.forEach((box, index) => {
    paintScale(stage, box, captions.floors[index] ?? null);
    if (layout.sort === 'bidders') paintBidders(stage, box);
    else if (layout.few) paintFewNames(stage, box, { rates, nearestGap });
  });
  paintTitles(stage, captions);
  paintAwards(stage, captions, alpha);
  paintNames(stage, alpha);
  context.restore();
}

function paintScale(stage: Stage, box: Box, floor: Captions['floors'][number]): void {
  const { context, layout, colors, font } = stage;
  const { unit } = layout;
  const x = box.x + TICK_RIGHT * unit;
  for (const { at, label } of ticksOf(box.group)) {
    const y = heightAt(stage, at);
    if (floor !== null && !floor.apart && Math.abs(y - floor.y) <= TEXT_GAP * unit) continue;
    writeText(
      context,
      label,
      { x, y },
      { font: font(500, 13), color: colors.soft, align: 'right' }
    );
  }
  if (floor !== null)
    writeText(context, '하한', floor, { font: font(800, 16), color: colors.ink, align: 'right' });
}

function paintBidders({ context, layout, colors, font, xOf }: Stage, box: Box): void {
  const { unit, bottom } = layout;
  const { lanes, start } = box;
  if (lanes.length === 0) return;
  const y = bottom - COUNT_ROW * unit;
  writeText(
    context,
    '참여 업체 수',
    { x: box.x + (TICK_RIGHT + 4) * unit, y },
    { font: font(600, 13), color: colors.soft, align: 'right' }
  );
  const marked = new Set(
    Array.from({ length: COUNT_MARKS }, (_, turn) =>
      Math.min(lanes.length - 1, Math.floor(((turn + 0.5) / COUNT_MARKS) * lanes.length))
    )
  );
  for (const index of marked) {
    const count = lanes[index]?.item.notice.bidderCount ?? null;
    if (count === null) continue;
    writeText(
      context,
      formatCount(count, '곳'),
      { x: xOf(start + index), y },
      { font: font(600, 14), color: colors.ink, align: 'center' }
    );
  }
}

const fewFont = ({ font }: Stage, weight: 600 | 700) => font(weight, 13);
const fewRoom = ({ layout: { pitch, unit } }: Stage) => pitch - 4 * unit;

/** 숫자가 잘리면 다른 값으로 읽힌다. 한 줄이라도 넘치면 이 그림에는 낙찰값을 적지 않는다. 고른 공고의 값은 아래 줄에 있다. */
function ratesFit(stage: Stage): boolean {
  const face = fewFont(stage, 700);
  const room = fewRoom(stage);
  return stage.layout.boxes.every(({ lanes }) =>
    lanes.every(({ item }) => textWidth(stage.context, item.notice.award.rate.text, face) <= room)
  );
}

function paintFewNames(
  stage: Stage,
  box: Box,
  { rates, nearestGap }: { readonly rates: boolean; readonly nearestGap: string | null }
): void {
  const { context, layout, colors, plotBottom, xOf } = stage;
  const { unit, nearest } = layout;
  box.lanes.forEach((lane, index) => {
    const x = xOf(box.start + index);
    const mine = lane.item.mine !== null;
    const { school, award } = lane.item.notice;
    const line = (text: string, row: number, face: string, color: string) =>
      writeText(
        context,
        text,
        { x, y: plotBottom + row * unit },
        { font: face, color, align: 'center' }
      );
    const face = fewFont(stage, mine ? 700 : 600);
    const name = fitText(context, shortSchoolName(school), face, fewRoom(stage));
    line(name, FEW_ROWS.school, face, mine ? colors.mineText : colors.ink);
    if (rates) line(award.rate.text, FEW_ROWS.award, fewFont(stage, 700), colors.awardText);
    // 이름이 없는 줄 아래에 차이만 적으면 어느 공고의 값인지 알 수 없다.
    if (lane === nearest && name !== '' && nearestGap !== null)
      paintNearestGap(stage, box, nearestGap, { x, row: rates ? FEW_ROWS.gap : FEW_ROWS.award });
  });
}

/** 이 줄에는 글이 하나뿐이라 옆 공고의 자리까지 쓴다. 상자 끝에서는 안쪽으로 옮긴다. 숫자가 잘리면 다른 값으로 읽히므로 줄여 쓰지 않는다. */
function paintNearestGap(
  { context, layout: { unit }, colors, font, plotBottom }: Stage,
  box: Box,
  text: string,
  lane: { readonly x: number; readonly row: number }
): void {
  const face = font(700, 13);
  const half = textWidth(context, text, face) / 2 + 4 * unit;
  if (2 * half > box.width) return;
  const x = Math.min(box.x + box.width - half, Math.max(box.x + half, lane.x));
  writeText(
    context,
    text,
    { x, y: plotBottom + lane.row * unit },
    { font: face, color: colors.mineText, align: 'center' }
  );
}

function paintTitles({ context, colors, font }: Stage, { titles }: Captions): void {
  const style = { font: font(TITLE_FONT.weight, TITLE_FONT.size), color: colors.ink };
  for (const { text, x, y } of titles) writeText(context, text, { x, y }, style);
}

function paintAwards(
  { context, layout, colors, font }: Stage,
  { awards }: Captions,
  alpha: number
): void {
  const { unit } = layout;
  for (const { x, y, width } of awards) {
    context.globalAlpha = alpha * 0.86;
    roundBox(context, {
      x: x - width / 2 - 5 * unit,
      y: y - 11 * unit,
      width: width + 10 * unit,
      height: 21 * unit,
      radius: 7 * unit
    });
    context.fillStyle = colors.panel;
    context.fill();
    context.globalAlpha = alpha;
    writeText(
      context,
      '낙찰',
      { x, y },
      { font: font(AWARD_FONT.weight, AWARD_FONT.size), color: colors.awardText, align: 'center' }
    );
  }
}

/** 줄에서 이름까지 선으로 잇는다. */
function paintNames(stage: Stage, alpha: number): void {
  const { context, layout, colors, font, plotBottom, xOf } = stage;
  const { unit, names } = layout;
  const inside = ({ x, width }: Layout['names'][number], at: number) =>
    Math.min(x + width - 4 * unit, Math.max(x + 4 * unit, at));
  for (const name of names) {
    const laneX = xOf(name.index);
    const target = name.stem ?? inside(name, laneX);
    context.beginPath();
    context.moveTo(laneX, plotBottom + 2 * unit);
    context.lineTo(target, plotBottom + 11 * unit);
    if (name.stem !== null) context.lineTo(inside(name, target), plotBottom + 28 * unit);
    context.lineWidth = 1.4 * unit;
    context.lineJoin = 'round';
    context.strokeStyle = colors.mineText;
    context.globalAlpha = alpha * 0.6;
    context.stroke();
    context.globalAlpha = alpha;
    writeText(
      context,
      name.text,
      { x: name.x, y: plotBottom + NAME_ROWS[name.level] * unit },
      { font: font(700, 13), color: colors.mineText }
    );
  }
}
