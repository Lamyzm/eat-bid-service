/**
 * @module 책임: 그림 위의 큰 글씨와 그림 아래 양 끝의 투찰 시각을 적는다. 자리가 모자라면 글씨를 줄이고, 그래도 넘치면 뒤의 글을 작게 다음 줄로 내린다. 한 줄에도
 * 들어가지 않는 업체 이름만 끝을 줄인다.
 */
import { fitText, textWidth, writeText } from '@/app/(workspace)/openings/_utils/brush';
import { share } from '@/app/(workspace)/openings/_utils/easing';

import { axisWidth, type Frame, type ReplayColors } from './frame';
import { headlineAt, momentText, type Headline, type HeadlinePart } from './headline';

const TONES = {
  plain: 'ink',
  soft: 'soft',
  mine: 'mineText',
  award: 'awardText'
} as const satisfies Record<HeadlinePart['tone'], keyof ReplayColors>;

const Y = { one: 30, first: 21, second: 46 };
const GAP = 13;
const SIZE = { most: 32, least: 24, step: 2, small: 17, medium: 0.62 };
/** 작은 글은 큰 글과 아랫줄이 맞게 조금 내린다. */
const DROP = { big: 0, medium: 2, small: 3 };
const FADE = { in: 200, out: 150 };

export function paintHeadline(frame: Frame): void {
  const { context, unit, colors, geometry, replay, timeline, shot, appeared } = frame;
  const headline = headlineAt(replay, timeline, shot.time);
  const alpha = appeared * shownAt(headline, shot.time);
  if (alpha <= 0) return;
  const { size, rows } = rowsOf(frame, headline.parts, geometry.plot.width);
  context.globalAlpha = alpha;
  for (const { y, parts } of rows) {
    let { x } = geometry.plot;
    for (const part of parts) {
      const face = fontOf(frame, part, size);
      writeText(
        context,
        part.text,
        { x, y: (y + DROP[part.size]) * unit },
        { font: face, color: colors[TONES[part.tone]] }
      );
      x += textWidth(context, part.text, face) + GAP * unit;
    }
  }
}

function shownAt({ since, until }: Headline, time: number): number {
  const entered = since === 0 ? 1 : share((time - since) / FADE.in);
  return until === null ? entered : entered * share((until - time) / FADE.out);
}

const fontOf = ({ font }: Frame, { size }: HeadlinePart, big: number): string =>
  size === 'big' ? font(800, big) : font(700, size === 'medium' ? big * SIZE.medium : SIZE.small);

type Parts = readonly HeadlinePart[];

function rowsOf(
  frame: Frame,
  parts: Parts,
  room: number
): {
  readonly size: number;
  readonly rows: readonly { readonly y: number; readonly parts: Parts }[];
} {
  let size: number = SIZE.most;
  while (size > SIZE.least && widthOf(frame, parts, size) > room) size -= SIZE.step;
  const last = parts.at(-1);
  if (last === undefined || parts.length === 1 || widthOf(frame, parts, size) <= room)
    return { size, rows: [{ y: Y.one, parts: shortened(frame, parts, size, room) }] };
  return {
    size,
    rows: [
      { y: Y.first, parts: shortened(frame, parts.slice(0, -1), size, room) },
      { y: Y.second, parts: shortened(frame, [{ ...last, size: 'small' }], size, room) }
    ]
  };
}

const widthOf = (frame: Frame, parts: Parts, size: number): number =>
  parts.reduce(
    (sum, part) => sum + textWidth(frame.context, part.text, fontOf(frame, part, size)),
    GAP * frame.unit * (parts.length - 1)
  );

/** 넘치는 만큼 업체 이름의 끝을 줄인다. */
function shortened(frame: Frame, parts: Parts, size: number, room: number): Parts {
  const over = widthOf(frame, parts, size) - room;
  if (over <= 0) return parts;
  return parts.map((part) => {
    if (part.name === undefined) return part;
    const { firm, tail } = part.name;
    const face = fontOf(frame, part, size);
    const left = textWidth(frame.context, firm, face) - over;
    return { ...part, text: `${fitText(frame.context, firm, face, left)}${tail}` };
  });
}

/** 그림 아래 양 끝에 첫 투찰과 마지막 투찰의 시각을 적는다. 가로가 넣은 순서라는 뜻이다. */
export function paintEnds(frame: Frame): void {
  const { context, unit, colors, font, geometry, replay, shot, appeared } = frame;
  const alpha = appeared * (1 - share(shot.zoom * 2));
  if (alpha <= 0) return;
  const { plot, height } = geometry;
  const style = { font: font(500, 13), color: colors.soft };
  const y = height - 19 * unit;
  const [first, last] = [replay.bids[0], replay.bids.at(-1)];
  const several = replay.bids.length > 1;
  context.globalAlpha = alpha;
  if (first !== undefined && first.submittedAt !== null)
    writeText(
      context,
      `${momentText(first.submittedAt)} ${several ? '첫 투찰' : '투찰'}`,
      { x: plot.x, y },
      style
    );
  if (!several || shot.placed < 1 || last === undefined || last.submittedAt === null) return;
  writeText(
    context,
    `${momentText(last.submittedAt)} 마지막 투찰`,
    { x: plot.x + axisWidth(frame), y },
    { ...style, align: 'right' }
  );
}
