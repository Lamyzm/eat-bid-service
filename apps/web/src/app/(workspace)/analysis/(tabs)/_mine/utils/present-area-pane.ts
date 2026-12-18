/**
 * @module 책임: 고른 지역 판의 표시 모델을 만든다 — 제목, 답 숫자(낙찰 값 가운데), 요약 칸, 분포 그림, 내 사업장 성적, 지금 열린 공고, 기준
 * 한 줄. 판의 조회 넷(요약·분포·내 성적·열린 공고)이 각자 실패할 수 있어 칸마다 따로 비운다.
 */
import type {
  AreaDistributionV1Response,
  AreaMeta,
  AreaSummaryV1Response
} from '@eatbid/contracts/api/v1/analysis';
import type { MyAreaRecordV1Response, MyBidBoardV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import {
  aboveFloorAnswer,
  areaFullTitle,
  belowFloorText,
  participantsText,
  splitAreaLabel,
  tooFewReason,
  type AreaFigureText
} from '@/entities/area-figure/utils/area-figure';
import type {
  DistributionMark,
  DistributionView
} from '@/entities/area-distribution/utils/distribution-view';
import {
  presentBidValue,
  type BidValueCellView
} from '@/entities/bid-value-cell/utils/present-bid-value';
import type { OpenNoticeView } from '@/entities/open-notice/components/open-notice-item';
import { MINE_FLOOR_PERCENT } from './mine-floor';
import { buildAreaDetailRoute, type AreaDetailRoute } from '@/routing/analysis';
import { buildAuctionRoute } from '@/routing/auction';
import { ANALYSIS_PERIOD_LABEL, type AnalysisPeriod } from '@/shared/lib/analysis-search';
import { formatCount } from '@/shared/lib/number-format';
import type { AnswerNumberView } from '@/shared/ui/answer-number';

import { presentAreaDistribution } from '@/entities/area-distribution/utils/present-area-distribution';

const KST = 'Asia/Seoul';
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const;
/** 판에 먼저 보이는 열린 공고 수다(시안). 나머지는 `N건 모두`로 넣을 공고 화면에서 본다. */
const OPEN_SHOWN = 6;

export interface PaneBusiness {
  readonly businessId: string;
  readonly name: string;
}

export interface RecordRowView {
  readonly businessId: string;
  readonly name: string;
  readonly entered: number;
  readonly won: number;
  readonly above: number;
  readonly under: number;
}

export interface OpenRowView {
  readonly notice: OpenNoticeView;
  /** 줄의 값 자리다. 값을 받는 사업장이 없으면 null이고 줄은 `–`를 둔다. */
  readonly value: BidValueCellView | null;
}

export type PaneDistribution =
  | { readonly kind: 'chart'; readonly view: DistributionView }
  | { readonly kind: 'too-few'; readonly reason: string }
  | { readonly kind: 'unread' };

export interface AreaPaneView {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  /** 판 머리 `지역 상세 ›`가 가는 그 지역 상세 화면이다(core9). 고른 기간이 이어진다. */
  readonly detailHref: AreaDetailRoute;
  readonly answer: AnswerNumberView;
  /** 답 숫자 위 이름의 표본 글 `공고 1,296건`이다. */
  readonly answerSample: string | null;
  readonly stats: readonly { readonly term: string; readonly detail: AreaFigureText }[];
  readonly distribution: PaneDistribution;
  readonly record:
    | { readonly kind: 'rows'; readonly rows: readonly RecordRowView[] }
    | { readonly kind: 'empty' }
    | { readonly kind: 'unread' };
  readonly open:
    | { readonly kind: 'rows'; readonly rows: readonly OpenRowView[]; readonly total: number }
    | { readonly kind: 'unread' };
  /** 판 아래 기준 한 줄 `개찰 2025-12-17 ~ 2026-12-16 · 12-16 07:40 계산`이다(AGENTS 7). */
  readonly basis: string | null;
}

interface Input {
  readonly id: string;
  readonly period: AnalysisPeriod;
  readonly summary: AreaSummaryV1Response;
  /** 하한율 90% 공고만의 요약이다(답 숫자). 못 읽었으면 null이고 답 숫자는 전체 요약으로 낸다. */
  readonly floorSummary: AreaSummaryV1Response | null;
  /** 하한율 90% 공고만의 내 성적이다(분포 그림의 내 값 점). 못 읽었으면 null이고 점을 그리지 않는다. */
  readonly floorRecord: MyAreaRecordV1Response | null;
  readonly distribution: AreaDistributionV1Response | null;
  readonly record: MyAreaRecordV1Response | null;
  readonly board: MyBidBoardV1Response | null;
  readonly businesses: readonly PaneBusiness[];
  /** 이 지역을 넣을 수 있는 내 사업장 id다(내 지역 목록 줄). 다른 지역이면 비었다. */
  readonly areaBusinessIds: readonly string[];
  /** 고른 사업장 id다. null이면 사업장 전체다. */
  readonly businessId: string | null;
}

const value = (text: string): AreaFigureText => ({ kind: 'value', text });
const pad = (n: number) => String(n).padStart(2, '0');

function closesText(instant: string): string {
  const at = Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
  return `${at.month}.${pad(at.day)} (${WEEKDAYS[at.dayOfWeek - 1] ?? ''}) ${pad(at.hour)}:${pad(at.minute)}`;
}

function basisText(meta: AreaMeta): string | null {
  if (meta.period === null) return null;
  const parts = [`개찰 ${meta.period.fromKst} ~ ${meta.period.throughKst}`];
  const computed = meta.lineage.computedAt;
  if (computed !== null) {
    const at = Temporal.Instant.from(computed).toZonedDateTimeISO(KST);
    parts.push(`${pad(at.month)}-${pad(at.day)} ${pad(at.hour)}:${pad(at.minute)} 계산`);
  }
  return parts.join(' · ');
}

function answerOf(summary: AreaSummaryV1Response): AnswerNumberView {
  const figure = summary.summary.aboveFloorPp;
  if (figure.kind === 'too-few')
    return { kind: 'empty', reason: tooFewReason(figure.count, '가운데 값') };
  return { kind: 'value', ...aboveFloorAnswer(figure) };
}

function recordOf(input: Input): AreaPaneView['record'] {
  if (input.record === null) return { kind: 'unread' };
  const names = new Map(input.businesses.map((business) => [business.businessId, business.name]));
  const rows = input.record.rows
    .filter((row) => input.businessId === null || row.businessId === input.businessId)
    .map((row) => {
      const gaps = row.bids.flatMap((bid) =>
        bid.aboveFloorPp === null ? [] : [bid.aboveFloorPp.value]
      );
      return {
        businessId: row.businessId,
        name: names.get(row.businessId) ?? '사업장',
        entered: row.enteredCount,
        won: row.wonCount,
        above: gaps.filter((gap) => !gap.startsWith('-')).length,
        under: gaps.filter((gap) => gap.startsWith('-')).length
      };
    })
    .toSorted((a, b) => b.entered - a.entered);
  return rows.length === 0 ? { kind: 'empty' } : { kind: 'rows', rows };
}

function openedDayText(instant: string): string {
  const at = Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
  return `${pad(at.month)}-${pad(at.day)}`;
}

function marksOf(input: Input): DistributionMark[] {
  // 분포는 하한율 90% 공고만이라 내 값 점도 같은 공고만이다 — 다른 하한율 공고의 값을 섞으면 하한선 위 %p가 같은 뜻이 아니다.
  if (input.floorRecord === null) return [];
  const names = new Map(input.businesses.map((business) => [business.businessId, business.name]));
  return input.floorRecord.rows
    .filter((row) => input.businessId === null || row.businessId === input.businessId)
    .flatMap((row) =>
      row.bids.flatMap((bid) =>
        bid.aboveFloorPp === null
          ? []
          : [
              {
                gapPp: bid.aboveFloorPp.value,
                businessName: names.get(row.businessId) ?? '사업장',
                dateText: openedDayText(bid.openedAt),
                won: bid.won
              }
            ]
      )
    );
}

function distributionOf(input: Input): PaneDistribution {
  if (input.distribution === null) return { kind: 'unread' };
  if (input.distribution.tooFew)
    return { kind: 'too-few', reason: tooFewReason(input.distribution.meta.sampleCount, '그림') };
  const median = (input.floorSummary ?? input.summary).summary.aboveFloorPp;
  const marks = marksOf(input);
  return {
    kind: 'chart',
    view: presentAreaDistribution({
      response: input.distribution,
      medianPp: median.kind === 'value' ? median.value.value : null,
      marks
    })
  };
}

/** 열린 공고 줄의 둘째 줄 글: 값 받는 첫 사업장 이름 + `외 N곳`, 값 안 받는 곳 수(core9 결정 3). */
function businessesText(
  cells: readonly { readonly name: string; readonly receives: boolean }[]
): string {
  const receiving = cells.filter((cell) => cell.receives);
  const rest = cells.length - receiving.length;
  const head = receiving[0];
  const parts = [
    head === undefined
      ? null
      : `${head.name}${receiving.length > 1 ? ` 외 ${receiving.length - 1}곳` : ''}`,
    rest === 0 ? null : `값 안 받는 곳 ${formatCount(rest, '곳')}`
  ].filter((part) => part !== null);
  return parts.length === 0 ? '넣을 사업장 없음' : parts.join(' · ');
}

function openOf(input: Input): AreaPaneView['open'] {
  if (input.board === null) return { kind: 'unread' };
  const names = new Map(input.businesses.map((business) => [business.businessId, business.name]));
  const rows = input.board.rows.toSorted((a, b) =>
    (a.closesAt ?? '').localeCompare(b.closesAt ?? '')
  );
  const shown = rows.slice(0, OPEN_SHOWN).map((row, index, list) => {
    const cells = (row.businessCells ?? [])
      // 지역 밖 칸은 이 공고에 넣지 못하는 사업장이라 줄에서 접고, 계정 사업장 목록에 없는 칸(읽는 사이에 지운 사업장)은 이름을 말할 수 없어 뺀다.
      .filter((cell) => cell.cell.state !== 'out-of-area' && names.has(cell.registeredBusinessId))
      .filter((cell) => input.businessId === null || cell.registeredBusinessId === input.businessId)
      .map((cell) => ({
        name: names.get(cell.registeredBusinessId) ?? '',
        receives: cell.cell.state !== 'not-receiving',
        view: presentBidValue(cell.cell)
      }));
    const previous = list[index - 1];
    const school = row.organizationLabel ?? '기관 이름 없음';
    const sameAsAbove =
      previous !== undefined &&
      previous.organizationLabel === row.organizationLabel &&
      previous.closesAt === row.closesAt;
    const first = cells.find((cell) => cell.receives);
    return {
      notice: {
        auctionId: row.auctionId,
        href: buildAuctionRoute({ auctionId: row.auctionId }),
        school,
        // eaT 품목 글은 `육류 , 가금류`처럼 쉼표 앞에 빈칸이 있다. 화면은 다른 품목 표기와 같이 가운뎃점으로 잇는다.
        item: row.itemLabel === null ? null : row.itemLabel.split(/\s*,\s*/).join('·'),
        sameAsAbove,
        closes: sameAsAbove || row.closesAt === null ? null : closesText(row.closesAt),
        businesses: businessesText(cells)
      },
      value: first?.view ?? null
    };
  });
  return { kind: 'rows', rows: shown, total: rows.length };
}

/** 답 숫자 위 표본 글이다. 하한율 90% 요약이면 `하한율 90% 공고 1,296건`(core9), 그것을 못 읽었으면 전체 `공고 N건`이다. */
function answerSampleOf(input: Input): string | null {
  const figure = (input.floorSummary ?? input.summary).summary.aboveFloorPp;
  if (figure.kind !== 'value') return null;
  return input.floorSummary === null
    ? `공고 ${formatCount(figure.count)}`
    : `하한율 ${MINE_FLOOR_PERCENT} 공고 ${formatCount(figure.count)}`;
}

export function presentAreaPane(input: Input): AreaPaneView {
  const { summary } = input;
  const reference = summary.area;
  const name = splitAreaLabel(reference.area.label, reference.area.code);
  const period = ANALYSIS_PERIOD_LABEL[input.period];
  const numbers = summary.summary;
  const businessCount =
    input.businessId === null
      ? input.areaBusinessIds.length
      : input.areaBusinessIds.filter((id) => id === input.businessId).length;
  return {
    id: input.id,
    title: areaFullTitle(name),
    subtitle: `${reference.wholeSido ? '시도 전체로 참가를 제한한 공고' : '참가제한지역'} · ${period}`,
    detailHref: buildAreaDetailRoute({ areaId: input.id, period: input.period }),
    answer: answerOf(input.floorSummary ?? summary),
    answerSample: answerSampleOf(input),
    stats: [
      { term: `${period} 공고`, detail: value(formatCount(numbers.auctionCount)) },
      { term: '학교', detail: value(formatCount(numbers.organizationCount, '곳')) },
      { term: '보통 참여', detail: participantsText(numbers.participants) },
      { term: '하한미달', detail: belowFloorText(numbers.belowFloor) },
      { term: '내 사업장', detail: value(formatCount(businessCount, '곳')) }
    ],
    distribution: distributionOf(input),
    record: recordOf(input),
    open: openOf(input),
    basis: basisText(summary.meta)
  };
}
