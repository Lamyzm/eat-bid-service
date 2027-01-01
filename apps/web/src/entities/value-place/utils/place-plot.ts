/**
 * @module 책임: 이번 값이 이 학교 지난 공고의 하한과 낙찰값 사이 어디에 서는지 그리는 그림의 자리를 셈한다. 줄 하나가 공고 하나이고 맨 아래 줄이 이번이다. 자릿수를
 * 빠뜨린 투찰처럼 멀리 떨어진 값은 끝에 세워, 그 하나 때문에 나머지가 한 점으로 뭉치지 않게 한다.
 */
import { formatValuePercent, withoutPercent } from '@/shared/lib/number-format';

const LEFT = 40;
const RIGHT = 60;
const TOP = 22;
const FOOT = 22;
/** 값의 끝에 두는 여백(%p)이다. */
const EDGE = 0.12;
/** 지난 공고의 값에서 이만큼(%p) 넘게 떨어진 값은 폭을 넓히지 못한다. */
const REACH = 1.5;
/** 줄 하나의 가장 낮은 높이와, 한 번에 세우는 공고 수다. */
const LEAST_ROW = 18;
const MOST_ROUNDS = 11;
const VALUE_HALF = 24;

/** 기초금액 대비 %다. 적는 글은 서버가 준 십진 글에서만 만들고, 숫자는 점의 자리에만 쓴다(AGENTS 15). */
export interface PlaceValue {
  readonly text: string;
  readonly at: number;
}

/** 하한율이 이 공고와 같고 하한과 낙찰값을 아는 지난 공고다. 오래된 것부터 선다. */
export interface PastNotice {
  readonly key: string;
  readonly month: number;
  /** `9월 17일` */
  readonly monthDay: string;
  readonly floor: PlaceValue;
  readonly win: PlaceValue;
}

export interface PlaceRound {
  readonly key: string;
  readonly name: string;
  readonly floor: PlaceValue;
  readonly win: PlaceValue;
}

export interface PlaceMark {
  readonly key: string;
  readonly rate: PlaceValue;
  /** 추천 값이다. 넣은 값과 색이 다르다. */
  readonly isOffer: boolean;
}

export interface PlaceRow {
  readonly key: string;
  readonly name: string;
  readonly y: number;
  readonly floorX: number;
  readonly winX: number;
  readonly win: string;
}

export interface PlacePlotView {
  readonly left: number;
  readonly top: number;
  readonly foot: number;
  readonly rowHeight: number;
  readonly ticks: readonly { readonly value: number; readonly x: number }[];
  readonly rows: readonly PlaceRow[];
  readonly nowY: number;
  /** 고르지 않은 사업장의 이번 값이다. */
  readonly others: readonly { readonly key: string; readonly x: number }[];
  readonly standing: {
    readonly x: number;
    readonly textX: number;
    readonly text: string;
    readonly isOffer: boolean;
  } | null;
}

const digitsOf = ({ text }: PlaceValue) => withoutPercent(formatValuePercent(text));

/** 최근 공고만 남기고 이름을 붙인다. 한 달에 한 번이면 달로, 아니면 날짜로 부른다. */
export function placeRounds(past: readonly PastNotice[]): readonly PlaceRound[] {
  const last = past.slice(-MOST_ROUNDS);
  const isMonthly = new Set(last.map(({ month }) => month)).size === last.length;
  return last.map(({ key, month, monthDay, floor, win }) => ({
    key,
    name: isMonthly ? `${month}월` : monthDay.replace('월 ', '.').replace('일', ''),
    floor,
    win
  }));
}

function domainOf(rounds: readonly PlaceRound[], marks: readonly PlaceMark[]) {
  const known = rounds.flatMap(({ floor, win }) => [floor.at, win.at]);
  const values = marks.map(({ rate }) => rate.at).toSorted((left, right) => left - right);
  // 지난 공고가 없으면 이번 값들의 가운데가 기준이다.
  const base = known.length > 0 ? known : values.slice(Math.floor(values.length / 2)).slice(0, 1);
  if (base.length === 0) return null;
  const [near, far] = [Math.min(...base) - REACH, Math.max(...base) + REACH];
  const shown = [...base, ...values.filter((at) => at >= near && at <= far)];
  return [Math.min(...shown) - EDGE, Math.max(...shown) + EDGE] as const;
}

export function placePlot(input: {
  readonly width: number;
  readonly height: number;
  readonly rounds: readonly PlaceRound[];
  readonly marks: readonly PlaceMark[];
  readonly standingKey: string | null;
}): PlacePlotView | null {
  const { width, height, marks, standingKey } = input;
  const domain = domainOf(input.rounds, marks);
  if (domain === null) return null;
  const [low, high] = domain;
  const room = Math.max(1, Math.floor((height - TOP - FOOT) / LEAST_ROW) - 1);
  const rounds = input.rounds.slice(-room);
  const rowHeight = (height - TOP - FOOT) / (rounds.length + 1);
  const xOf = (at: number) =>
    LEFT + ((Math.min(high, Math.max(low, at)) - low) / (high - low)) * (width - LEFT - RIGHT);
  const yOf = (index: number) => TOP + rowHeight * (index + 0.5);
  const standing = marks.find(({ key }) => key === standingKey) ?? null;
  const step = high - low > 6 ? 2 : 1;
  const first = Math.ceil(low);
  return {
    left: LEFT,
    top: TOP,
    foot: height - FOOT,
    rowHeight,
    ticks: Array.from(
      { length: Math.max(0, Math.floor((high - first) / step) + 1) },
      (_, index) => {
        const value = first + index * step;
        return { value, x: xOf(value) };
      }
    ),
    rows: rounds.map(({ key, name, floor, win }, index) => ({
      key,
      name,
      y: yOf(index),
      floorX: xOf(floor.at),
      winX: xOf(win.at),
      win: digitsOf(win)
    })),
    nowY: yOf(rounds.length),
    others: marks.flatMap(({ key, rate }) =>
      key === standingKey ? [] : [{ key, x: xOf(rate.at) }]
    ),
    standing:
      standing === null
        ? null
        : {
            x: xOf(standing.rate.at),
            textX: Math.min(
              width - RIGHT - VALUE_HALF,
              Math.max(VALUE_HALF, xOf(standing.rate.at))
            ),
            text: digitsOf(standing.rate),
            isOffer: standing.isOffer
          }
  };
}
