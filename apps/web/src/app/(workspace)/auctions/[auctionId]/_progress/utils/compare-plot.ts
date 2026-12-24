/**
 * @module 책임: 이 학교 지난 낙찰값과 내가 넣은 값, eatbid 값을 한 줄 위에 놓을 자리를 셈한다. 축은 지난 낙찰값과 eatbid 값이 정하고, 멀리 떨어진 내 값은 축을
 * 넓히지 않고 끝에 세워 어느 쪽 밖인지 보인다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { swarm, type SwarmSpot } from '@/app/(workspace)/auctions/[auctionId]/_utils/swarm';

const EDGE = 24;
/** 축을 넓혀 담는 내 값의 거리(%p)다. */
const REACH = 1.5;
/** 이름표 하나가 차지하는 폭이다. */
const LABEL = 92;
const MOST_LABELS = 4;
/** 점의 가장 작은 반지름과 큰 반지름이다. 높은 판에서는 점이 커지고 위아래로 더 벌어진다. */
const DOT = { least: 6, most: 9 } as const;
/** 점 하나 크기를 키우는 데 쓰는 높이다. */
const GROW = 40;
/** 이름표, eatbid 값, 눈금이 차지하는 높이다. */
const ROOM = { label: 42, eatbid: 36, ticks: 30, stem: 30 } as const;

export interface OwnMark {
  readonly key: string;
  readonly name: string;
  readonly rate: Rate;
}

export interface PlacedMark extends OwnMark {
  readonly x: number;
  readonly outside: 'low' | 'high' | null;
}

export interface ComparePlot {
  readonly wins: readonly SwarmSpot[];
  readonly marks: readonly PlacedMark[];
  readonly labels: readonly (PlacedMark & { readonly labelX: number })[];
  readonly eatbidX: number | null;
  /** 점의 반지름이다. */
  readonly dot: number;
  /** 지난 낙찰값이 서는 줄, 이름표의 값, eatbid 값, 눈금의 세로 자리다. */
  readonly axis: number;
  readonly labelY: number;
  readonly eatbidY: number;
  readonly foot: number;
  readonly ticks: readonly { readonly x: number; readonly text: string }[];
}

export function comparePlot(input: {
  readonly width: number;
  readonly height: number;
  readonly wins: readonly Rate[];
  readonly marks: readonly OwnMark[];
  readonly eatbid: Rate | null;
  /** 이름표를 다 세울 수 없을 때 이름을 남길 사업장이다. */
  readonly firstKey: string | null;
}): ComparePlot {
  const { width, height, wins, marks, eatbid, firstKey } = input;
  const base = [...wins, ...(eatbid === null ? [] : [eatbid])].map(({ at }) => at);
  const [near, far] =
    base.length === 0
      ? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]
      : [Math.min(...base) - REACH, Math.max(...base) + REACH];
  const all = [
    ...base,
    ...marks.map(({ rate }) => rate.at).filter((at) => at >= near && at <= far)
  ];
  const low = Math.floor(Math.min(...all) * 2) / 2;
  const high = Math.max(low + 0.5, Math.ceil(Math.max(...all) * 2) / 2);
  const place = (at: number) =>
    EDGE + ((Math.min(high, Math.max(low, at)) - low) / (high - low)) * (width - EDGE * 2);
  const labelRoom = marks.length === 0 ? 0 : ROOM.label + ROOM.stem;
  const eatbidRoom = eatbid === null ? 0 : ROOM.eatbid;
  const spare = Math.max(0, height - labelRoom - eatbidRoom - ROOM.ticks - DOT.least * 2);
  const dot = Math.min(DOT.most, DOT.least + Math.floor(Math.max(0, spare - 40) / GROW));
  const spots = swarm(
    wins.map(({ at }) => place(at)),
    dot
  );
  const rise = Math.max(dot, ...spots.map(({ across }) => dot - across));
  const depth = Math.max(dot, ...spots.map(({ across }) => across + dot));
  const loose = Math.max(0, height - labelRoom - rise - depth - eatbidRoom - ROOM.ticks);
  const axis = labelRoom + rise + loose * 0.4;
  const eatbidY = axis + depth + (eatbid === null ? 0 : 12 + Math.min(loose * 0.15, 24));
  const placed = marks
    .map((mark) => ({
      ...mark,
      x: place(mark.rate.at),
      outside:
        mark.rate.at < low ? ('low' as const) : mark.rate.at > high ? ('high' as const) : null
    }))
    .toSorted((left, right) => left.x - right.x);
  const room = Math.max(1, Math.min(MOST_LABELS, Math.floor(width / LABEL)));
  const named =
    placed.length <= room
      ? placed
      : placed.filter(({ key }, index) => (firstKey === null ? index === 0 : key === firstKey));
  const step = high - low > 4 ? 1 : 0.5;
  return {
    wins: spots,
    marks: placed,
    labels: spread(named, width),
    eatbidX: eatbid === null ? null : place(eatbid.at),
    dot,
    axis,
    labelY: axis - rise - ROOM.stem,
    eatbidY,
    foot: Math.min(height - ROOM.ticks, eatbidY + 24 + loose * 0.3),
    ticks: Array.from({ length: Math.floor((high - low) / step + 0.001) + 1 }, (_, index) => {
      const at = low + index * step;
      return { x: place(at), text: at.toFixed(1) };
    })
  };
}

/** 이름표를 왼쪽부터 벌려 세우고, 오른쪽을 넘으면 통째로 당긴다. */
function spread(marks: readonly PlacedMark[], width: number) {
  const half = LABEL / 2;
  let last = Number.NEGATIVE_INFINITY;
  const labels = marks.map((mark) => {
    last = Math.max(mark.x, half, last + LABEL);
    return { ...mark, labelX: last };
  });
  const over = Math.max(0, last - (width - half));
  return labels.map((label) => ({ ...label, labelX: label.labelX - over }));
}
