/**
 * @module 책임: 공고 하나의 사업장마다 값 칸을 표의 값 칸 하나와 카드의 값 묶음으로 옮긴다. 값이 없는 까닭은 섞지 않는다 — 88% 공고(`–`), 이용권 없음, 공고를
 * 열면 나오는 값, 계산 전, 값을 내지 않는 공고는 다른 사실이다. 서버의 `summary`가 아니라 사업장마다의 칸으로 그린다.
 */
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';
import { formatBidValuePercent, formatWon } from '@/shared/lib/number-format';

type Cell = NoticeValueRowWire['businesses'][number]['cell'];
type Position = Extract<Cell, { state: 'value' }>['position'];
type AbsentReason = Exclude<Cell['state'], 'value'>;

/** 일부 사업장만 값이 있을 때 나머지 사업장이다. 값이 있는 사업장만 말없이 보이지 않는다. */
export interface Rest {
  readonly reason: 'not-opened' | 'not-computed';
  readonly count: number;
}

interface Value {
  readonly businessId: string | null;
  readonly rate: string;
  readonly percent: string;
  readonly amount: string;
  readonly national: boolean;
}

export type ValueCell =
  | {
      readonly kind: 'value';
      readonly percent: string;
      readonly amount: string;
      readonly national: boolean;
      readonly rest: Rest | null;
    }
  | {
      readonly kind: 'range';
      readonly low: string;
      readonly high: string;
      readonly rest: Rest | null;
    }
  | { readonly kind: 'absent'; readonly reason: AbsentReason };

export interface ValueGroup {
  readonly percent: string;
  readonly amount: string;
  readonly national: boolean;
  /** 값·금액·출처가 같은 묶음의 열쇠다. */
  readonly key: string;
  /** 같은 값을 받은 사업장 이름이다. 사업장 없는 계정은 비어 있다. */
  readonly businesses: readonly string[];
}

export type CardValues =
  | {
      readonly kind: 'values';
      readonly groups: readonly ValueGroup[];
      /** 사업장이 여럿인데 모두 같은 값이다. */
      readonly sameFor: number | null;
      /** 값을 받지 못한 사업장이다. 말없이 빠지지 않는다. */
      readonly without: readonly {
        readonly businessId: string;
        readonly name: string;
        readonly reason: AbsentReason;
      }[];
    }
  | { readonly kind: 'absent'; readonly reason: AbsentReason };

function valueOf(businessId: string | null, position: Position, national: boolean): Value {
  const rate = position.baseRelativeRate.value;
  return {
    businessId,
    rate,
    percent: formatBidValuePercent(rate),
    amount: wholeWon(position.amount.amount),
    national
  };
}

/** 금액은 원 단위로 내린 값이라 소수점 아래는 0이다. */
function wholeWon(amount: string): string {
  return formatWon(amount.split('.')[0] ?? amount);
}

function valuesOf(row: NoticeValueRowWire): readonly Value[] {
  if (row.businesses.length === 0)
    return row.national.state === 'value' ? [valueOf(null, row.national.position, true)] : [];
  return row.businesses.flatMap(({ businessId, cell }) =>
    cell.state === 'value'
      ? [valueOf(businessId, cell.position, cell.method === 'national-rule')]
      : []
  );
}

/** 값이 하나도 없을 때의 까닭이다. 사업장마다 다르면 사용자가 할 일이 있는 까닭이 앞선다. */
const REASON_ORDER = [
  'floor-rate-excluded',
  'no-pass',
  'not-opened',
  'not-computed',
  'not-offered'
] as const satisfies readonly AbsentReason[];

function absentReason(row: NoticeValueRowWire): AbsentReason {
  const states =
    row.businesses.length === 0
      ? [row.national.state]
      : row.businesses.map(({ cell }) => cell.state);
  const reasons = states.flatMap((state) => (state === 'value' ? [] : [state]));
  return REASON_ORDER.find((reason) => reasons.includes(reason)) ?? 'not-computed';
}

/** 두 까닭이 함께 있으면 공고를 열어 볼 수 있는 쪽을 먼저 말한다. */
function restOf(row: NoticeValueRowWire): Rest | null {
  for (const reason of ['not-opened', 'not-computed'] as const) {
    const count = row.businesses.filter(({ cell }) => cell.state === reason).length;
    if (count > 0) return { reason, count };
  }
  return null;
}

export function presentValueCell(row: NoticeValueRowWire): ValueCell {
  const values = valuesOf(row).toSorted((left, right) => compareDecimals(left.rate, right.rate));
  const [low] = values;
  const high = values.at(-1);
  if (low === undefined || high === undefined) return { kind: 'absent', reason: absentReason(row) };
  const rest = restOf(row);
  if (low.percent !== high.percent)
    return { kind: 'range', low: low.percent, high: high.percent, rest };
  return {
    kind: 'value',
    percent: low.percent,
    amount: low.amount,
    national: values.every(({ national }) => national),
    rest
  };
}

/** 읽은 공고의 값이 모두 전국 값이다. 이름표를 줄마다 되풀이하지 않고 열 머리에 한 번만 둔다. */
export function onlyNational(rows: readonly NoticeValueRowWire[]): boolean {
  const values = rows.flatMap(valuesOf);
  return values.length > 0 && values.every(({ national }) => national);
}

export function presentCardValues(
  row: NoticeValueRowWire,
  nameOf: (businessId: string) => string
): CardValues {
  const values = valuesOf(row).toSorted((left, right) => compareDecimals(left.rate, right.rate));
  if (values.length === 0) return { kind: 'absent', reason: absentReason(row) };
  const groups = new Map<string, { value: Value; names: string[] }>();
  for (const value of values) {
    const key = `${value.percent} ${value.amount} ${value.national}`;
    const group = groups.get(key) ?? { value, names: [] };
    if (value.businessId !== null) group.names.push(nameOf(value.businessId));
    groups.set(key, group);
  }
  const without = row.businesses.flatMap(({ businessId, cell }) =>
    cell.state === 'value' ? [] : [{ businessId, name: nameOf(businessId), reason: cell.state }]
  );
  return {
    kind: 'values',
    groups: [...groups].map(([key, { value, names }]) => ({
      key,
      percent: value.percent,
      amount: value.amount,
      national: value.national,
      businesses: names
    })),
    sameFor: groups.size === 1 && without.length === 0 && values.length > 1 ? values.length : null,
    without
  };
}

/** 이 공고에서 보이는 서로 다른 값이다. 가려진 값은 응답에 없으므로 나오지 않는다. */
export function shownPercents(row: NoticeValueRowWire): readonly string[] {
  return [...new Set(valuesOf(row).map(({ percent }) => percent))];
}
