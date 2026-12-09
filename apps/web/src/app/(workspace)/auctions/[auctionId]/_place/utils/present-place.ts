/**
 * @module 책임: "값이 놓인 자리" 한 줄 그림의 좌표(눈금·하한선·낙찰 값·사업장마다 내 값과 eatbid 값의 자리)를 기초금액 대비 % 축 하나로 정한다.
 *
 * 개찰 전에는 하한선을 그리지 않는다 — 하한은 개찰 때 정해져 미리 그린 범위가 "있을 법한 자리"로 읽힌다(#281 반증 B1). 하한미달 면은 하한
 * 왼쪽에만 둔다. 좌표는 0~100(%)이라 그리는 쪽이 폭에 매이지 않는다.
 */
import { scaled } from '@/app/(workspace)/auctions/[auctionId]/_utils/base-rate';
import type { Phase } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import type {
  BusinessValueRow,
  ValueCell
} from '@/app/(workspace)/auctions/[auctionId]/_values/utils/present-values';

export interface PlaceMark {
  readonly key: string;
  readonly label: '내 값' | 'eatbid 값';
  readonly pos: number;
  readonly text: string;
  readonly below: boolean;
}

export interface PlaceGroup {
  readonly key: string;
  readonly name: string;
  readonly marks: readonly PlaceMark[];
}

export interface PlaceView {
  readonly ticks: readonly { readonly pos: number; readonly text: string }[];
  readonly floor: { readonly pos: number; readonly text: string } | null;
  readonly winning: { readonly pos: number; readonly text: string } | null;
  readonly groups: readonly PlaceGroup[];
  /** 그림을 읽지 못하는 사람을 위한 한 문장이다. 값은 위 판에 글자로 있다. */
  readonly summary: string;
}

/** 소수 셋째 % → 천분 단위 정수. */
function milli(rate: string): number {
  return Number(scaled(rate, 3));
}

function tickText(value: number): string {
  return (value / 1000).toFixed(1);
}

function markOf(cell: ValueCell | null, label: PlaceMark['label'], key: string) {
  if (cell === null || cell.kind !== 'value') return [];
  return [{ key, label, rate: cell.rate, below: cell.state === 'below' }];
}

export function presentPlace(input: {
  readonly phase: Phase;
  readonly rows: readonly BusinessValueRow[];
  /** 기초금액 대비 %(소수 셋째)다. */
  readonly floor: string | null;
  readonly winning: string | null;
  readonly winnerName: string | null;
}): PlaceView | null {
  const raw = input.rows.map((row) => ({
    key: row.businessId,
    name: row.name,
    marks: [
      ...markOf(row.own, '내 값', `${row.businessId}-own`),
      ...markOf(row.eatbid, 'eatbid 값', `${row.businessId}-eatbid`)
    ]
  }));
  const floor = input.phase === 'before-open' ? null : input.floor;
  const values = [
    ...raw.flatMap((group) => group.marks.map((mark) => milli(mark.rate))),
    ...(floor === null ? [] : [milli(floor)]),
    ...(input.winning === null ? [] : [milli(input.winning)])
  ];
  if (raw.every((group) => group.marks.length === 0)) return null;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = Math.max(100, Math.round((high - low) * 0.15));
  const step = high - low > 1500 ? 500 : high - low > 700 ? 200 : 100;
  const from = Math.floor((low - pad) / step) * step;
  const to = Math.ceil((high + pad) / step) * step;
  const pos = (value: number) => ((value - from) / (to - from)) * 100;
  const ticks = Array.from({ length: Math.round((to - from) / step) + 1 }, (_unused, index) => {
    const value = from + index * step;
    return { pos: pos(value), text: tickText(value) };
  });
  const marks = raw.flatMap((group) => group.marks);
  return {
    ticks,
    floor: floor === null ? null : { pos: pos(milli(floor)), text: `${floor}%` },
    winning:
      input.winning === null
        ? null
        : {
            pos: pos(milli(input.winning)),
            text:
              input.winnerName === null
                ? `${input.winning}%`
                : `${input.winning}% · ${input.winnerName}`
          },
    // 값이 없는 사업장은 그림에 줄을 두지 않는다. 까닭(입금 확인 전·계산 전)은 위 사업장 값 판이 말한다.
    groups: raw
      .filter((group) => group.marks.length > 0)
      .map((group) => ({
        key: group.key,
        name: group.name,
        marks: group.marks.map((mark) => ({
          key: mark.key,
          label: mark.label,
          pos: pos(milli(mark.rate)),
          text: `${mark.rate}%`,
          below: mark.below
        }))
      })),
    summary: `기초금액 대비 % 한 줄에 놓은 값 ${marks.length}개${floor === null ? '' : `, 하한선 ${floor}%`}${input.winning === null ? '' : `, 낙찰 값 ${input.winning}%`}`
  };
}
