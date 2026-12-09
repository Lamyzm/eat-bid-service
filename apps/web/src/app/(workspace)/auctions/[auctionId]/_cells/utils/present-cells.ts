/**
 * @module 책임: 공고 비교 층 응답 하나에서 "비슷한 공고" 판의 학교 층 문장(첫 공고 상태 포함)과 같은 지역·같은 품목 층의 문장·품목별 표·
 * 지역 고르개를 만든다(#499).
 *
 * 층은 학교 → 칸 → 지역 순서로 넓어지고 층마다 몇 건을 셌는지 말한다. 판은 품목이 실제로 바꾸는 것만 말한다 — 공고 수, 보통 참여 업체 수, 기초금액 규모다. 낙찰 값(%)은 품목이 바꾸지 못하므로 이 판에 없다
 * (#499 판정 (다)). 칸은 서버가 정하고, 여기서는 이 공고 칸을 볼지 지역 전체를 볼지만 고른다 — 이 공고 칸의 가운데 값이 없으면(공고가
 * 적거나 품목을 모름) 지역 전체를 본다.
 */
import type {
  AuctionItemCell,
  AuctionItemCellsV1Response,
  ItemCellCounts,
  ItemCellOrganizationLayer,
  ItemCellStatistics
} from '@eatbid/contracts/api/v1/auctions';
import { customerStateCopy } from '@eatbid/state-words';

import type { AuctionItemCellsRead } from '@/api/auctions/server';
import { groupDigits } from '@/shared/lib/number-format';

import {
  areaText,
  computedAtText,
  floorRateText,
  itemsText,
  manWonText,
  periodText
} from './cells-text';

type CellsResult = Extract<AuctionItemCellsV1Response['result'], { readonly kind: 'cells' }>;

export interface CellsRow {
  readonly key: string;
  readonly label: string;
  readonly isThisAuction: boolean;
  readonly rounds: string;
  readonly participation: string;
  readonly baseAmount: string;
}

export interface CellsArea {
  readonly key: string;
  readonly label: string;
  readonly href: `/auctions/${string}`;
  readonly current: boolean;
}

export interface CellsView {
  /** 무엇을 몇 건 셌는지다. */
  readonly scope: readonly string[];
  /** 가운데 값 문장이다. 공고가 적어 가운데 값이 없으면 비어 있다. */
  readonly summary: readonly string[];
  /** 지역 전체로 넓혔을 때 이 공고와 품목이 같은 공고 수다. 가운데 값 뒤에 두어 그 값이 이 품목의 값으로 읽히지 않게 한다. */
  readonly note: string | null;
  readonly rows: readonly CellsRow[];
  readonly caption: string;
  /** 참가제한지역이 둘 이상일 때만 있다. */
  readonly areas: readonly CellsArea[];
}

/** 학교 층이다. 앞선 공고가 하나도 없을 때만 첫 공고이고, 그때는 비워 두지 않고 상태 사전의 말로 그 사실을 보인다. */
export type SchoolView =
  | { readonly kind: 'first'; readonly label: string }
  | { readonly kind: 'history'; readonly scope: string; readonly summary: readonly string[] };

export type CellsSection =
  | { readonly kind: 'cells'; readonly view: CellsView }
  | { readonly kind: 'empty'; readonly sentence: string }
  | { readonly kind: 'area-unknown' }
  | { readonly kind: 'floor-unknown' }
  | { readonly kind: 'failed' };

export const EMPTY = '–';

/** `subject`는 가운데 값이 어느 공고들의 값인지다(예: `이 지역 공고는`). 없으면 바로 앞 범위 문장의 공고를 받는다. */
function summaryOf(statistics: ItemCellStatistics, subject = ''): string[] {
  const sentences = [
    `${subject}기초금액이 보통 ${manWonText(statistics.medianBaseAmount.amount)}이에요.`
  ];
  if (statistics.medianBidderCount !== null)
    sentences.push(`보통 ${groupDigits(statistics.medianBidderCount)}곳이 참여했어요.`);
  return sentences;
}

function rowOf(
  key: string,
  label: string,
  counts: ItemCellCounts,
  isThisAuction: boolean
): CellsRow {
  const statistics = counts.statistics;
  return {
    key,
    label,
    isThisAuction,
    rounds: `${groupDigits(counts.roundCount)}건`,
    participation:
      statistics?.medianBidderCount == null
        ? EMPTY
        : `${groupDigits(statistics.medianBidderCount)}곳`,
    baseAmount: statistics === null ? EMPTY : manWonText(statistics.medianBaseAmount.amount)
  };
}

function cellKey(cell: AuctionItemCell): string {
  return cell.items.kind === 'items' ? cell.items.items.join('+') : 'none';
}

/** 가운데 값이 있는 칸은 한 줄씩, 공고가 적은 칸은 한 줄로 모은다. 합계 줄이 칸 줄의 합과 맞아야 한다. */
function rowsOf(result: CellsResult): CellsRow[] {
  const shown = result.cells.filter((cell) => cell.statistics !== null);
  const few = result.cells.filter((cell) => cell.statistics === null);
  const rows = shown.map((cell) =>
    rowOf(cellKey(cell), itemsText(cell.items), cell, cell.matchesAuction)
  );
  if (few.length > 0) {
    const rounds = few.reduce((sum, cell) => sum + cell.roundCount, 0);
    rows.push({
      key: 'few',
      label: `공고가 적은 품목 ${groupDigits(few.length)}가지`,
      isThisAuction: few.some((cell) => cell.matchesAuction),
      rounds: `${groupDigits(rounds)}건`,
      participation: EMPTY,
      baseAmount: EMPTY
    });
  }
  if (result.unknownItemRoundCount > 0) {
    rows.push({
      key: 'unknown',
      label: '품목 모름',
      isThisAuction: false,
      rounds: `${groupDigits(result.unknownItemRoundCount)}건`,
      participation: EMPTY,
      baseAmount: EMPTY
    });
  }
  rows.push(rowOf('all', '모든 품목', result.areaTotal, false));
  return rows;
}

/** 센 범위의 앞부분이다. 칸은 지역과 하한율이 같은 공고에서 나누므로 둘을 함께 말한다. */
function areaScope(result: CellsResult): string {
  return `참가제한지역이 ${areaText(result.area)}이고 낙찰하한율이 ${floorRateText(result.floorRate.value)}%인 공고`;
}

function captionOf(result: CellsResult, computedAt: string | null): string {
  const base = `${areaScope(result)}예요.`;
  return computedAt === null ? base : `${base} ${computedAtText(computedAt)} 기준이에요.`;
}

function areasOf(result: CellsResult, auctionId: string): CellsArea[] {
  if (result.areas.length < 2) return [];
  return result.areas.map((area, index) => ({
    key: area.codeValueId,
    label: areaText(area),
    // 첫 지역은 기본값이라 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
    href:
      index === 0
        ? `/auctions/${encodeURIComponent(auctionId)}`
        : `/auctions/${encodeURIComponent(auctionId)}?${new URLSearchParams({ area: area.codeValueId }).toString()}`,
    current: area.codeValueId === result.area.codeValueId
  }));
}

function viewOf(result: CellsResult, auctionId: string, computedAt: string | null): CellsView {
  const scopeHead = areaScope(result);
  const period = periodText(result.period);
  const own = result.cells.find((cell) => cell.matchesAuction) ?? null;
  if (own !== null && own.statistics !== null) {
    const items =
      own.items.kind === 'items' ? `품목이 ${itemsText(own.items)}인` : '품목 제한이 없는';
    return {
      scope: [`${scopeHead} 중 ${items} 공고가 ${period} ${groupDigits(own.roundCount)}건 있었어요.`],
      summary: summaryOf(own.statistics),
      note: null,
      rows: rowsOf(result),
      caption: captionOf(result, computedAt),
      areas: areasOf(result, auctionId)
    };
  }
  // 이 공고 칸이 작으면 지역 전체로 넓힌다. 가운데 값의 주어를 "이 지역 공고"로 밝히고, 같은 품목 공고 수는 그 뒤에 둔다.
  const total = result.areaTotal;
  const note =
    own !== null
      ? `이 공고와 품목이 같은 공고는 ${groupDigits(own.roundCount)}건이에요.`
      : result.auctionItems === null
        ? null
        : '이 공고와 품목이 같은 공고는 없어요.';
  return {
    scope: [`${scopeHead}가 ${period} ${groupDigits(total.roundCount)}건 있었어요.`],
    summary: total.statistics === null ? [] : summaryOf(total.statistics, '이 지역 공고는 '),
    note,
    rows: rowsOf(result),
    caption: captionOf(result, computedAt),
    areas: areasOf(result, auctionId)
  };
}

/**
 * 학교 층 문장이다. 기간은 칸 층과 다르게 12달이라 문장에 연도까지 적는다. 12달 창이 비어도 그 앞에 공고가 있었으면 첫 공고가 아니다 —
 * 서버가 따로 센 앞선 공고 수가 0일 때만 첫 공고 표지를 낸다.
 */
export function presentSchool(layer: ItemCellOrganizationLayer | null): SchoolView | null {
  if (layer === null) return null;
  if (layer.priorRoundCount === 0) {
    const copy = customerStateCopy('school.first-auction');
    return { kind: 'first', label: copy.label ?? copy.title };
  }
  const period = periodText(layer.period, true);
  if (layer.counts.roundCount === 0) {
    return { kind: 'history', scope: `이 학교가 ${period} 낸 공고는 없어요.`, summary: [] };
  }
  const statistics = layer.counts.statistics;
  return {
    kind: 'history',
    scope: `이 학교는 ${period} 공고를 ${groupDigits(layer.counts.roundCount)}건 냈어요.`,
    summary: statistics === null ? [] : summaryOf(statistics)
  };
}

/** 칸 요약 읽기 하나를 판의 갈래로 바꾼다. 읽지 못했으면 null을 받는다. */
export function presentCells(
  read: AuctionItemCellsRead | null,
  auctionId: string
): CellsSection | null {
  if (read === null) return { kind: 'failed' };
  // 공고가 없으면 화면 전체가 없음이라 이 판을 그리지 않는다.
  if (read.kind === 'not-found') return null;
  const result = read.response.result;
  if (result.kind === 'area-unobserved') return { kind: 'area-unknown' };
  if (result.kind === 'floor-rate-unobserved') return { kind: 'floor-unknown' };
  if (result.areaTotal.roundCount === 0) {
    return {
      kind: 'empty',
      sentence: `${areaScope(result)}가 ${periodText(result.period)} 없었어요.`
    };
  }
  return { kind: 'cells', view: viewOf(result, auctionId, read.response.meta.build.computedAt) };
}

export interface CellsPanelView {
  readonly school: SchoolView | null;
  readonly section: CellsSection;
}

/** 판 하나의 두 층이다. 읽지 못했으면 학교 층도 없고 실패 한 덩이만 남는다. */
export function presentCellsPanel(
  read: AuctionItemCellsRead | null,
  auctionId: string
): CellsPanelView | null {
  const section = presentCells(read, auctionId);
  if (section === null) return null;
  const school = read?.kind === 'cells' ? presentSchool(read.response.organization) : null;
  return { school, section };
}
