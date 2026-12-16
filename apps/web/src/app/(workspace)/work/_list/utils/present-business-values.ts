/**
 * @module 책임: 공고 한 줄의 사업장 값 칸(서버 union)을 그 줄에 보일 칸·접을 사업장·좁은 폭 한 줄 글·줄 앞 모양으로 가른다.
 *
 * 값 칸의 갈래와 글은 entity `bid-value-cell`이 소유한다. 여기서는 어느 사업장 칸을 이 줄에 둘지만 정한다(시안 work.html):
 * - 이 공고 참가 지역 밖의 사업장(`out-of-area`)은 이 공고와 무관하므로 줄에 두지 않는다.
 * - 넣을 지역이 미정인 사업장(`not-receiving`)은 값이 나오는 사업장이 있으면 줄에 두지 않는다(되풀이가 값을 가린다). 그 사실은 조건 판
 *   `지역 미정` 표지가 말한다. 값이 나오는 사업장이 없으면 이름과 `–`를 셋까지 두고 까닭은 `–`의 팁이다.
 * - 값이 나오는 사업장이 모두 `값을 드리지 않는 공고`(하한 88%)면 사업장마다 `–`를 늘어놓지 않고 `–` 하나로 둔다.
 * - 값이 나오는 사업장 칸은 셋까지 두고 나머지는 `N곳 더보기`로 접는다. 칸 폭이 모자라면 둘·하나만 두는데, 몇 칸이 서는지는 칸 폭을
 *   아는 CSS(container query)가 고르므로 여기서는 1·2·3칸을 둘 때의 `N곳 더보기`을 모두 만든다. 줄 높이가 정해져 있어 넘는 칸은 잘려
 *   말없이 사라지고, 이름을 한두 글자까지 줄이면 읽히지 않는다. 접은 사업장의 이름과 값은 팁·숨은 글로 읽힌다.
 */
import type { BidBoardBusinessCellWire, BusinessValueModelsWire } from '@eatbid/contracts/api/v1/me';
import { valueModelWords } from '@eatbid/state-words';

import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import type { RowMarkKind } from '@/entities/row-mark/utils/present-row-mark';
import { formatCount } from '@/shared/lib/number-format';

import type { WorkBusiness } from '@/app/(workspace)/work/_utils/present-work-businesses';

/** 넣을 지역이 미정이라 값이 나오지 않는 사업장 한 곳이다. 까닭은 값 칸 팁으로 읽힌다. */
export interface NotReceivingEntry {
  readonly name: string;
  readonly reason: string;
}

export interface ValueEntry {
  readonly businessId: string;
  readonly name: string;
  readonly cell: BidValueCellView;
  /** 이 값을 낸 이번 달 선정 모델 이름(`K2`)이다. 값이 아닌 칸이거나 목록을 받지 않았으면 null이다(ADR 0124). */
  readonly model: string | null;
}

/** 값이 나오는 사업장이 없는 줄에서 이름을 늘어놓는 상한이다. 넘으면 `N곳 더보기`이다. */
export const GRAY_NAMES_SHOWN = 3;

/** 한 줄에 칸으로 두는 값이 나오는 사업장 수다. 넘으면 `N곳 더보기`로 접는다. */
export const VALUE_ENTRIES_SHOWN = 3;

/** 접은 사업장 한 곳의 팁 한 줄(`이름: 90.114%`)이다. */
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
      /** 칸을 k개 둘 때 `N곳 더보기`로 접는 값이 나오는 사업장이다(`folds[k - 1]`). 칸 수는 `entries` 길이까지다. */
      readonly folds: readonly (readonly FoldedEntry[])[];
      /** 값이 나오는 사업장 전부다. 좁은 폭은 칸 대신 범위 한 줄이라 눌러 여는 목록으로 사업장마다의 값에 닿는다. */
      readonly all: readonly FoldedEntry[];
    }
  /** 값이 나오는 사업장이 모두 값을 드리지 않는 공고다. 까닭은 숨은 글로만 읽힌다. */
  | { readonly kind: 'not-offered'; readonly reason: string }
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
  const modelOf = new Map(valueModels.map((entry) => [entry.registeredBusinessId, valueModelWords(entry.selection.modelId).name]));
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
    else receiving.push({
      businessId: business.id,
      name: business.name,
      cell,
      model: cell.kind === 'value' ? (modelOf.get(business.id) ?? null) : null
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
    return { kind: 'not-offered', reason: first.reason } as const;
  const entries = receiving.slice(0, VALUE_ENTRIES_SHOWN);
  const folded = receiving.map((entry) => ({ name: entry.name, text: foldedText(entry.cell), model: entry.model }));
  return {
    kind: 'values',
    entries,
    folds: entries.map((_, index) => folded.slice(index + 1)),
    all: folded
  } as const;
}

/** 접은 칸의 글이다. 값이 아닌 칸은 칸에 보이는 글 그대로 둔다 — 까닭 문장을 새로 짓지 않는다. */
function foldedText(cell: BidValueCellView): string {
  switch (cell.kind) {
    case 'value':
      return `${cell.number}${cell.unit}${cell.national === null ? '' : ` ${cell.national.label}`}`;
    case 'not-computed':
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
