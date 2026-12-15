/**
 * @module 책임: 값이 놓인 자리 그림의 점 이름표를 겹치지 않게 놓는 규칙(06-details §6.6)을 폭 하나에서 정한다. 줄 둘까지 온 이름표를 쌓아 보고,
 * 넘치면 짧은 꼴(이름 앞 여덟 자…)로 다시 보고, 그래도 넘치면 `낙찰 값` 이름표만 남기고 내 사업장 점에는 번호 표지만 단다 — 번호는 옆 `내 결과`
 * 목록의 같은 번호와 짝이다.
 *
 * DOM을 재지 않는다. 글 폭은 글자 종류로 어림한다 — 같은 입력이면 서버·브라우저·시험이 같은 배치를 낸다.
 */

/** 이름표 글 13px 기준 한 글자 폭(px)이다. 한글·한자는 정사각, 그 밖은 대략 반 폭이다. 모자라지 않게 넉넉히 잡는다. */
const WIDE_CHAR = 13.5;
const NARROW_CHAR = 7.6;
const PADDING = 8;
/** 같은 줄의 두 이름표 사이 최소 틈(px)이다. */
const GAP = 6;
export const MAX_LANES = 2;
/** 번호 표지를 쌓는 줄 수다. 번호는 짧아 이름표보다 많이 쌓아도 그림 위쪽 안에 든다. */
export const MAX_NUMBER_LANES = 4;
/** 번호 글 한 자리 폭과 양옆 틈(px)이다. */
const DIGIT = 7.6;
const NUMBER_PADDING = 3;
export const SHORT_NAME_CHARS = 8;

export interface DotLabelInput {
  readonly id: string;
  /** 점의 가로 좌표(px)다. */
  readonly x: number;
  /** 이름(사업장 이름)이다. 낙찰 값처럼 이름이 없는 이름표는 null이다. */
  readonly name: string | null;
  /** 이름 뒤 글(`내 값 90.302%`)이다. */
  readonly tail: string;
  /** 번호 표지로 물러날 때 쓸 번호다. 늘 남는 이름표(낙찰 값)는 null이다. */
  readonly number: number | null;
}

export interface PlacedLabel {
  readonly id: string;
  readonly x: number;
  readonly lane: number;
  readonly left: number;
  readonly width: number;
  readonly text: string;
}

export interface DotLabelLayout {
  readonly mode: 'full' | 'short' | 'numbered';
  readonly labels: readonly PlacedLabel[];
  /** 이름표 대신 번호 표지를 단 점이다. */
  readonly numbered: readonly {
    readonly id: string;
    readonly x: number;
    readonly number: number;
    readonly lane: number;
  }[];
}

export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ᄀ-ᇿ㄰-㆏가-힣一-鿿]/.test(char) ? WIDE_CHAR : NARROW_CHAR;
  return Math.ceil(width) + PADDING;
}

export function shortName(name: string): string {
  const chars = [...name];
  return chars.length <= SHORT_NAME_CHARS ? name : `${chars.slice(0, SHORT_NAME_CHARS).join('')}…`;
}

function textOf(label: DotLabelInput, short: boolean): string {
  if (label.name === null) return label.tail;
  return `${short ? shortName(label.name) : label.name} ${label.tail}`;
}

/** 이름표를 x 순서로 줄 둘에 쌓는다. 어느 줄에도 들어가지 않으면 null이다. */
function stack(
  labels: readonly DotLabelInput[],
  width: number,
  short: boolean
): PlacedLabel[] | null {
  const ends = Array.from({ length: MAX_LANES }, () => Number.NEGATIVE_INFINITY);
  const placed: PlacedLabel[] = [];
  for (const label of labels.toSorted((left, right) => left.x - right.x)) {
    const text = textOf(label, short);
    const boxWidth = textWidth(text);
    if (boxWidth > width) return null;
    const left = Math.min(Math.max(0, label.x - boxWidth / 2), width - boxWidth);
    const lane = ends.findIndex((end) => left >= end + GAP);
    if (lane === -1) return null;
    ends[lane] = left + boxWidth;
    placed.push({ id: label.id, x: label.x, lane, left, width: boxWidth, text });
  }
  return placed;
}

export function layoutDotLabels(labels: readonly DotLabelInput[], width: number): DotLabelLayout {
  const full = stack(labels, width, false);
  if (full !== null) return { mode: 'full', labels: full, numbered: [] };
  const short = stack(labels, width, true);
  if (short !== null) return { mode: 'short', labels: short, numbered: [] };
  const kept = labels.filter((label) => label.number === null);
  return {
    mode: 'numbered',
    labels: stack(kept, width, true) ?? [],
    numbered: stackNumbers(labels.filter((label) => label.number !== null))
  };
}

/**
 * 번호 표지를 x 순서로 줄 넷에 쌓는다(점 위치는 그대로 두고 위로만 민다). 넷에도 안 들어가면 가장 먼저 비는 줄에 놓는다 — 그때도
 * 번호는 남아 점마다 표지가 있다는 약속은 지킨다.
 */
function stackNumbers(labels: readonly DotLabelInput[]): DotLabelLayout['numbered'] {
  const ends = Array.from({ length: MAX_NUMBER_LANES }, () => Number.NEGATIVE_INFINITY);
  return labels
    .toSorted((left, right) => left.x - right.x)
    .map((label) => {
      const number = label.number ?? 0;
      const half = (String(number).length * DIGIT + NUMBER_PADDING * 2) / 2;
      const free = ends.findIndex((end) => label.x - half >= end);
      const lane = free === -1 ? ends.indexOf(Math.min(...ends)) : free;
      ends[lane] = label.x + half;
      return { id: label.id, x: label.x, number, lane };
    });
}
