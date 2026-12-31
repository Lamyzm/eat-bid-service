/**
 * @module 책임: 가로 시각 줄의 자리를 정한다. 9시부터 17시까지이고, 그 밖의 시각에 마감하는 공고가 있으면 그만큼 넓힌다. 구슬 아래 한마디가 옆 한마디와 겹치지 않으려면
 * 한 시간의 폭이 얼마여야 하는지도 센다.
 */
import { kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';

import type { HourSlot } from './day-board';

export interface HourRange {
  readonly from: number;
  readonly to: number;
}

export function hourRange(hours: readonly number[]): HourRange {
  return { from: Math.min(9, ...hours), to: Math.max(17, ...hours) };
}

/** 줄의 왼쪽 끝에서 그 시각까지의 몫(0~1)이다. 줄 밖의 시각은 끝에 멈춘다. */
export function hourShare(hour: number, { from, to }: HourRange): number {
  return (Math.min(to, Math.max(from, hour)) - from) / (to - from);
}

/** 공고가 있는 가장 가까운 다른 시각까지의 시간 수다. 다른 시각이 없으면 줄이 넓어도 두 시간이면 넉넉하다. */
export function hourGap(hour: number, taken: readonly number[]): number {
  return Math.min(2, ...taken.flatMap((other) => (other === hour ? [] : [Math.abs(other - hour)])));
}

/** 웹 글꼴(Pretendard)로 쓴 한 줄의 폭을 em으로 어림한다. */
function textWidth(text: string): number {
  return [...text].reduce(
    (width, letter) => width + (letter === ' ' ? 0.24 : /\d/.test(letter) ? 0.62 : 0.87),
    0
  );
}

/** 이웃한 두 한마디 사이에 둘 틈(em)이다. */
const NOTE_GAP = 0.5;

/**
 * 이 시각의 한마디가 서려면 한 시간의 폭이 몇 em이어야 하는가다. 이웃한 한마디와 부딪칠 만큼 좁으면 `hour-line.css`가 이 한마디를 비운다. 둘 가운데 낙찰이, 같으면 늦은
 * 시각이 남는다. 비켜 줄 이웃이 없으면 0이다. 그 이웃도 비어 있는지는 보지 않으므로, 세 시각이 잇달아 있으면 좁은 창에서 첫 말이 설 수 있어도 비운다. 비운 말도 구슬을 짚거나 칸을
 * 펼치면 나온다.
 */
export function noteRoom({ hour, note }: NotedHour, slots: readonly NotedHour[]): number {
  if (note === null) return 0;
  const noted = slots.filter((slot) => slot.note !== null);
  const before = noted.findLast((slot) => slot.hour < hour);
  const after = noted.find((slot) => slot.hour > hour);
  return Math.max(
    0,
    ...[before, after].flatMap((other) => {
      if (other === undefined || other.note === null) return [];
      const isWon = note.kind === 'won';
      const isOtherWon = other.note.kind === 'won';
      const yields = isWon === isOtherWon ? other.hour > hour : isOtherWon;
      if (!yields) return [];
      const width = (textWidth(note.text) + textWidth(other.note.text)) / 2 + NOTE_GAP;
      return [width / Math.abs(other.hour - hour)];
    })
  );
}

type NotedHour = Pick<HourSlot, 'hour' | 'note'>;

/** 줄에 이름이 서는 시각이다. */
export function hoursIn({ from, to }: HourRange): readonly number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** 오늘 지금의 시각(시, 분은 소수)이다. 오늘이 아닌 날은 하나도 지나지 않아 null이다. */
export function hourOfNow(day: string, now: number): number | null {
  if (day !== kstDateTextOf(now)) return null;
  const { hour, minute } = kstTimeOf(now);
  return hour + minute / 60;
}
