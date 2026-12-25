/**
 * @module 책임: 공고 한 줄의 사업장 값 칸(서버 union)을 그 줄에 보일 칸·값 안 받는 곳 수·좁은 폭 한 줄 글·줄 앞 모양으로 가른다.
 *
 * 값 칸의 갈래와 글은 entity `bid-value-cell`이 소유한다. 여기서는 어느 사업장 칸을 이 줄에 둘지만 정한다(시안 work.html):
 * - 이 공고 참가 지역 밖의 사업장(`out-of-area`)은 이 공고와 무관하므로 줄에 두지 않는다.
 * - 넣을 지역이 미정인 사업장(`not-receiving`)은 값이 나오는 사업장이 있으면 이름을 늘어놓지 않고 값 칸 뒤 `값 안 받는 곳 N곳`
 *   한 마디로 센다 — 되풀이가 값을 가리지 않으면서 빠진 사업장이 있다는 사실은 줄에 남긴다. 사업장마다의 까닭은 팁이다.
 *   값이 나오는 사업장이 없으면 이름과 `–`를 셋까지 두고 까닭은 `–`의 팁이다.
 * - 값이 나오는 사업장이 모두 `값을 드리지 않는 공고`(하한 88%)면 사업장마다 `–`를 늘어놓지 않고 `–` 하나로 둔다.
 * - 값이 나오는 사업장 칸은 접지 않고 줄에 잇달아 둔다(12-18 확정 시안 대조). 칸 폭을 넘는 끝 칸은 눈에서 잘리지만 DOM에 남아
 *   낭독은 모두 읽고, 좁은 폭은 범위 한 줄 옆 단추로 사업장마다의 값을 연다.
 */
import type {
  BidBoardBusinessCellWire,
  BusinessValueModelsWire
} from '@eatbid/contracts/api/v1/me';

import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import { producingModelName } from '@/entities/bid-value-cell/utils/present-value-model';
import type { RowMarkKind } from '@/entities/row-mark/utils/present-row-mark';
import { formatCount } from '@/shared/lib/number-format';

export interface WorkBusiness {
  readonly id: string;
  readonly name: string;
  /** 넣을 지역을 아는 사업장이다. 지역을 아직 정하지 않은 사업장은 값이 나오지 않는다(서버 값 칸 `not-receiving`, 화면 표지 `지역 미정`). */
  readonly receiving: boolean;
}

/** 넣을 지역이 미정이라 값이 나오지 않는 사업장 한 곳이다. 까닭은 값 칸 팁으로 읽힌다. */
export interface NotReceivingEntry {
  readonly name: string;
  readonly reason: string;
}

export interface ValueEntry {
  readonly businessId: string;
  readonly name: string;
  readonly cell: BidValueCellView;
  /** 이 칸의 값을 낸 모델 이름(`K2`)이다. 선정 모델 값이 아니거나(물러선 값·전국 규칙) 목록을 받지 않았으면 null이다(ADR 0124). */
  readonly model: string | null;
}

/** 값이 나오는 사업장이 없는 줄에서 이름을 늘어놓는 상한이다. 넘으면 `외 N곳`이다. */
export const GRAY_NAMES_SHOWN = 3;

/** 좁은 폭에서 눌러 여는 목록의 사업장 한 줄(이름과 값)이다. */
export interface FoldedEntry {
  readonly name: string;
  readonly text: string;
  /** 값을 낸 이번 달 선정 모델 이름이다. 없으면 null이다. */
  readonly model: string | null;
}

export type BusinessValuesView =
  | {
      readonly kind: 'values';
      readonly entries: readonly ValueEntry[];
      /** 이 공고에 걸렸지만 넣을 지역이 미정이라 값이 나오지 않는 사업장이다. 칸 뒤 `값 안 받는 곳 N곳`으로 센다. */
      readonly notReceiving: readonly NotReceivingEntry[];
      /** 값이 나오는 사업장 전부다. 좁은 폭은 칸 대신 범위 한 줄이라 눌러 여는 목록으로 사업장마다의 값에 닿는다. */
      readonly all: readonly FoldedEntry[];
    }
  /** 값이 나오는 사업장이 모두 값을 드리지 않는 공고다. 까닭은 숨은 글로만 읽힌다. */
  | {
      readonly kind: 'not-offered';
      readonly reason: string;
      readonly notReceiving: readonly NotReceivingEntry[];
    }
  /** 값이 나오는 사업장이 이 줄에 없다. 지역 미정 사업장 이름을 셋까지 둔다. */
  | {
      readonly kind: 'not-receiving-only';
      readonly shown: readonly NotReceivingEntry[];
      readonly more: number;
    }
  | { readonly kind: 'none' };

export interface RowValues {
  readonly view: BusinessValuesView;
  /** 좁은 폭(400)의 값 한 줄. 값 범위(`90.123–90.456%`)와 따로 붙는 `계산 전 N곳`이다. */
  readonly summary: { readonly text: string; readonly rest: string | null; readonly dim: boolean };
  readonly mark: RowMarkKind;
}

export function presentBusinessValues(
  cells: readonly BidBoardBusinessCellWire[] | undefined,
  businesses: readonly WorkBusiness[],
  selected: readonly string[],
  valueModels: readonly BusinessValueModelsWire[] = []
): RowValues {
  const cellOf = new Map((cells ?? []).map((entry) => [entry.registeredBusinessId, entry.cell]));
  const modelsOf = new Map(valueModels.map((entry) => [entry.registeredBusinessId, entry]));
  const chosen = new Set(selected);
  const receiving: ValueEntry[] = [];
  const gray: NotReceivingEntry[] = [];
  for (const business of businesses) {
    if (chosen.size > 0 && !chosen.has(business.id)) continue;
    const wire = cellOf.get(business.id);
    // 칸이 없는 사업장은 이 공고에 걸리지 않은 것이다(서버가 지역 밖이라 싣지 않음). 값을 지어내지 않는다.
    if (wire === undefined || wire.state === 'out-of-area') continue;
    const cell = presentBidValue(wire);
    if (cell.kind === 'not-receiving') gray.push({ name: business.name, reason: cell.reason });
    else
      receiving.push({
        businessId: business.id,
        name: business.name,
        cell,
        model: producingModelName(wire, modelsOf.get(business.id))
      });
  }
  return {
    view: viewOf(receiving, gray),
    summary: summaryOf(receiving),
    mark: markOf(receiving)
  };
}

function viewOf(receiving: readonly ValueEntry[], gray: readonly NotReceivingEntry[]) {
  if (receiving.length === 0) {
    if (gray.length === 0) return { kind: 'none' } as const;
    return {
      kind: 'not-receiving-only',
      shown: gray.slice(0, GRAY_NAMES_SHOWN),
      more: Math.max(0, gray.length - GRAY_NAMES_SHOWN)
    } as const;
  }
  const first = receiving[0]!.cell;
  if (first.kind === 'not-offered' && receiving.every((entry) => entry.cell.kind === 'not-offered'))
    return { kind: 'not-offered', reason: first.reason, notReceiving: gray } as const;
  return {
    kind: 'values',
    entries: receiving,
    notReceiving: gray,
    all: receiving.map((entry) => ({
      name: entry.name,
      text: foldedText(entry.cell),
      model: entry.model
    }))
  } as const;
}

/** 눌러 여는 목록 한 줄의 글이다. 값이 아닌 칸은 칸에 보이는 글 그대로 둔다 — 까닭 문장을 새로 짓지 않는다. */
function foldedText(cell: BidValueCellView): string {
  switch (cell.kind) {
    case 'value':
      return `${cell.number}${cell.unit}${cell.national === null ? '' : ` ${cell.national.label}`}`;
    case 'not-computed':
    case 'not-opened':
    case 'no-pass':
      return cell.text;
    case 'not-offered':
    case 'not-receiving':
    case 'out-of-area':
      return cell.reason;
  }
}

/**
 * 값 숫자는 이미 소수 셋으로 맞춘 글이다. 소수 자리 수가 같아 숫자 단위 사전 순이 곧 크기 순이므로 글끼리 견준다 — 부동소수로 바꿔 다시
 * 계산하지 않는다.
 */
function summaryOf(receiving: readonly ValueEntry[]): RowValues['summary'] {
  const numbers = receiving.flatMap((entry) =>
    entry.cell.kind === 'value' ? [entry.cell.number] : []
  );
  const pending = receiving.filter((entry) => entry.cell.kind === 'not-computed').length;
  const rest = pending === 0 ? null : `계산 전 ${formatCount(pending, '곳')}`;
  if (numbers.length === 0) return { text: pending > 0 ? '계산 전' : '–', rest: null, dim: true };
  const sorted = numbers.toSorted((left, right) =>
    left.localeCompare(right, 'en', { numeric: true })
  );
  const low = sorted[0]!;
  const high = sorted.at(-1)!;
  return { text: low === high ? `${low}%` : `${low}–${high}%`, rest, dim: false };
}

function markOf(receiving: readonly ValueEntry[]): RowMarkKind {
  if (receiving.some((entry) => entry.cell.kind === 'value')) return 'value-ready';
  if (receiving.some((entry) => entry.cell.kind === 'not-computed')) return 'value-pending';
  return 'no-value';
}
