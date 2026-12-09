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

/** 센 조건 하나다. 조건 셋을 한 문장에 넣으면 숨이 차서 칩으로 따로 보이고, 문장은 "이 조건에 맞는 공고"로 받는다. */
export interface CellsCondition {
  readonly label: string;
  readonly value: string;
}

export interface CellsView {
  readonly conditions: readonly CellsCondition[];
  /** 조건에 맞는 공고를 몇 건 셌는지다. */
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
  | {
      readonly kind: 'empty';
      readonly conditions: readonly CellsCondition[];
      readonly sentence: string;
    }
  | { readonly kind: 'area-unknown' }
  | { readonly kind: 'floor-unknown' }
  | { readonly kind: 'failed' };

export const EMPTY = '–';

/**
 * `subject`는 가운데 값이 어느 공고들의 값인지다(예: `이 지역 공고의 `). 없으면 바로 앞 범위 문장의 공고를 받는다. 두 문장은 늘 그런 값을
 * 말하므로 같은 꼴(`…은 보통 …이에요`)로 쓴다.
 */
function summaryOf(statistics: ItemCellStatistics, subject = ''): string[] {
  const sentences = [
    `${subject}기초금액은 보통 ${manWonText(statistics.medianBaseAmount.amount)}이에요.`
  ];
  if (statistics.medianBidderCount !== null)
    sentences.push(`참여 업체는 보통 ${groupDigits(statistics.medianBidderCount)}곳이에요.`);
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
      label: `그 밖의 품목(${groupDigits(few.length)}가지)`,
      isThisAuction: few.some((cell) => cell.matchesAuction),
      rounds: `${groupDigits(rounds)}건`,
      participation: EMPTY,
      baseAmount: EMPTY
    });
  }
  if (result.unknownItemRoundCount > 0) {
    rows.push({
      key: 'unknown',
      label: '품목 정보 없음',
      isThisAuction: false,
      rounds: `${groupDigits(result.unknownItemRoundCount)}건`,
      participation: EMPTY,
      baseAmount: EMPTY
    });
  }
  rows.push(rowOf('all', '전체', result.areaTotal, false));
  return rows;
}

/** 칸은 참가제한지역과 하한율이 같은 공고에서 나누므로 두 조건은 늘 보인다. */
function areaConditions(result: CellsResult): CellsCondition[] {
  return [
    { label: '참가제한지역', value: areaText(result.area) },
    { label: '낙찰하한율', value: `${floorRateText(result.floorRate.value)}%` }
  ];
}

/** 표 이름이다. 숫자 옆 시각은 문장이 아니라 라벨(`… 기준`)로 쓴다. */
function captionOf(computedAt: string | null): string {
  return computedAt === null ? '품목별 공고' : `품목별 공고, ${computedAtText(computedAt)} 기준`;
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
  const period = periodText(result.period);
  const own = result.cells.find((cell) => cell.matchesAuction) ?? null;
  if (own !== null && own.statistics !== null) {
    return {
      conditions: [...areaConditions(result), { label: '품목', value: itemsText(own.items) }],
      scope: [`이 조건에 맞는 공고가 ${period} ${groupDigits(own.roundCount)}건 있었어요.`],
      summary: summaryOf(own.statistics),
      note: null,
      rows: rowsOf(result),
      caption: captionOf(computedAt),
      areas: areasOf(result, auctionId)
    };
  }
  // 이 공고 칸이 작으면 지역 전체로 넓힌다. 가운데 값의 주어를 "이 지역 공고"로 밝히고, 같은 품목 공고 수는 그 뒤에 둔다.
  const total = result.areaTotal;
  const note =
    own !== null
      ? `이 중 품목이 같은 공고는 ${groupDigits(own.roundCount)}건이에요.`
      : result.auctionItems === null
        ? null
        : '이 중 품목이 같은 공고는 없어요.';
  return {
    conditions: areaConditions(result),
    scope: [`이 조건에 맞는 공고가 ${period} ${groupDigits(total.roundCount)}건 있었어요.`],
    summary: total.statistics === null ? [] : summaryOf(total.statistics, '이 지역 공고의 '),
    note,
    rows: rowsOf(result),
    caption: captionOf(computedAt),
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
  // 날짜를 길게 읽으면 할 말(건수)이 뒤로 밀린다. 창은 개찰 달 앞 12달이라 "최근 1년"이고, 정확한 기간은 응답 계보에 남는다.
  if (layer.counts.roundCount === 0) {
    return { kind: 'history', scope: '이 학교가 최근 1년 동안 낸 공고는 없어요.', summary: [] };
  }
  const statistics = layer.counts.statistics;
  return {
    kind: 'history',
    scope: `이 학교는 최근 1년 동안 공고를 ${groupDigits(layer.counts.roundCount)}건 냈어요.`,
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
      conditions: areaConditions(result),
      sentence: `이 조건에 맞는 공고가 ${periodText(result.period)} 없었어요.`
    };
  }
  return { kind: 'cells', view: viewOf(result, auctionId, read.response.meta.build.computedAt) };
}

/** 지역 전체로 넓혔거나 조건에 맞는 공고가 없으면 품목 조건이 없으므로 층 제목도 "같은 지역"이다. */
export function areaLayerTitle(section: CellsSection): string {
  const conditions =
    section.kind === 'cells'
      ? section.view.conditions
      : section.kind === 'empty'
        ? section.conditions
        : null;
  if (conditions !== null && !conditions.some((condition) => condition.label === '품목'))
    return '같은 지역';
  return '같은 지역·같은 품목';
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
