/**
 * @module 책임: 지역 상세 머리(빵부스러기·제목·기간)·답 숫자·요약 칸·같은 시도 다른 지역·기준 한 줄의 표시 모델을 만든다. 칸마다 읽기가
 * 따로 실패할 수 있어 칸마다 `unread`를 둔다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import type {
  AreaMeta,
  AreaSummaryV1Response,
  NationalAreasV1Response
} from '@eatbid/contracts/api/v1/analysis';
import { Temporal } from '@eatbid/domain';

import {
  aboveFloorAnswer,
  areaFullTitle,
  areaTitle,
  belowFloorText,
  participantsText,
  splitAreaLabel,
  tooFewReason,
  type AreaFigureText
} from '@/entities/area-figure/utils/area-figure';
import { buildNationalRoute, type NationalRoute } from '@/routing/analysis';
import { ANALYSIS_PERIOD_LABEL, type AnalysisPeriod } from '@/shared/lib/analysis-search';
import { formatCount, formatPercentPointDelta } from '@/shared/lib/number-format';
import type { AnswerNumberView } from '@/shared/ui/answer-number';

import { KST, pad } from './area-dates';

export interface Crumb {
  readonly label: string;
  /** 지금 화면(마지막 조각)은 null이다. 시도 조각은 전국 탭의 그 시도를 펼친 채로 연다. */
  readonly href: '/analysis' | NationalRoute | null;
}

export interface AreaHeadingView {
  readonly crumbs: readonly Crumb[];
  readonly title: string;
  readonly subtitle: string;
}

export interface SiblingView {
  readonly id: string;
  readonly name: string;
  readonly auctionCount: number;
  readonly median: AreaFigureText;
}

export type Section<T> = T | { readonly kind: 'unread' };

export function areaName(summary: AreaSummaryV1Response) {
  const { area } = summary.area;
  return splitAreaLabel(area.label, area.code);
}

export function presentHeading(
  summary: AreaSummaryV1Response,
  period: AnalysisPeriod
): AreaHeadingView {
  const name = areaName(summary);
  const sido = summary.area.sido;
  const sidoName = name.sido ?? null;
  const crumbs: Crumb[] = [
    { label: '심화 분석', href: '/analysis' },
    { label: '전국', href: '/analysis/national' },
    ...(sido === null || sidoName === null
      ? []
      : [{ label: sidoName, href: buildNationalRoute({ sidoId: sido.codeValueId }) }]),
    { label: areaTitle(name), href: null }
  ];
  const range = summary.meta.period;
  return {
    crumbs,
    title: `${areaFullTitle(name)} 공고`,
    subtitle: [
      summary.area.wholeSido ? '시도 전체로 참가를 제한한 공고' : '참가제한지역',
      ANALYSIS_PERIOD_LABEL[period],
      range === null ? null : `개찰 ${range.fromKst} ~ ${range.throughKst}`
    ]
      .filter((part) => part !== null)
      .join(' · ')
  };
}

export function presentAnswer(summary: AreaSummaryV1Response): AnswerNumberView {
  const figure = summary.summary.aboveFloorPp;
  if (figure.kind === 'too-few')
    return { kind: 'empty', reason: tooFewReason(figure.count, '가운데 값') };
  return { kind: 'value', ...aboveFloorAnswer(figure) };
}

const value = (text: string): AreaFigureText => ({ kind: 'value', text });

/**
 * 요약 칸이다(core9 `이 지역만 연 · 함께 연 · 경남 전체를 연`). `이 지역만 연`은 이 지역 공고에서 다른 지역과 함께 연 공고를 뺀 수다.
 * `경남 전체를 연`은 같은 시도 `전체` 코드로 연 공고 수(전국 응답의 그 시도 전체 줄)다 — 이 지역 업체도 넣을 수 있는 공고라 함께 보인다.
 * 그 줄을 못 읽었으면 칸을 비운다.
 */
export function presentStats(
  summary: AreaSummaryV1Response,
  period: AnalysisPeriod,
  wholeSidoCount: number | null
): readonly { readonly term: string; readonly detail: AreaFigureText }[] {
  const numbers = summary.summary;
  const sido = areaName(summary).sido;
  return [
    {
      term: `${ANALYSIS_PERIOD_LABEL[period]} 공고`,
      detail: value(
        `${formatCount(numbers.auctionCount)} · 학교 ${formatCount(numbers.organizationCount, '곳')}`
      )
    },
    { term: '보통 참여', detail: participantsText(numbers.participants) },
    { term: '하한미달', detail: belowFloorText(numbers.belowFloor) },
    {
      term: '이 지역만 연 공고',
      detail: value(formatCount(Math.max(0, numbers.auctionCount - numbers.jointAreaCount)))
    },
    { term: '함께 연 공고', detail: value(formatCount(numbers.jointAreaCount)) },
    ...(summary.area.wholeSido
      ? []
      : [
          {
            term: `${sido ?? '시도'} 전체를 연 공고`,
            detail:
              wholeSidoCount === null
                ? ({
                    kind: 'empty',
                    reason: `${customerStateCopy('cell.read-failed', { subject: '공고 수' }).title}.`
                  } as const)
                : value(formatCount(wholeSidoCount))
          }
        ])
  ];
}

/** 같은 시도의 다른 시군구다. 공고 많은 순이고 지금 지역은 뺀다. 시도 전체 줄은 목록 머리 링크(전국 탭의 그 시도)가 맡는다. */
export function presentSiblings(
  national: NationalAreasV1Response | null,
  summary: AreaSummaryV1Response
): Section<{
  readonly kind: 'rows';
  readonly sidoName: string | null;
  readonly rows: readonly SiblingView[];
}> {
  if (national === null) return { kind: 'unread' };
  const sidoId = summary.area.sido?.codeValueId ?? null;
  const sido = national.sidos.find((row) => row.sido.codeValueId === sidoId);
  const id = summary.area.area.codeValueId;
  return {
    kind: 'rows',
    sidoName: areaName(summary).sido,
    rows: (sido?.areas ?? [])
      .filter((row) => row.area.codeValueId !== id)
      .toSorted((a, b) => b.auctionCount - a.auctionCount)
      .map((row) => ({
        id: row.area.codeValueId,
        name: areaTitle(splitAreaLabel(row.area.label, row.area.code)),
        auctionCount: row.auctionCount,
        median:
          row.aboveFloorPp.kind === 'value'
            ? { kind: 'value', text: formatPercentPointDelta(row.aboveFloorPp.value.value) }
            : { kind: 'empty', reason: tooFewReason(row.aboveFloorPp.count, '가운데 값') }
      }))
  };
}

/** 화면 아래 기준 한 줄 `개찰 2025-11-25 ~ 2026-11-24 · 11-24 07:40 계산 · 출처 eaT 개찰 결과`다(AGENTS 7). */
export function basisText(meta: AreaMeta): string | null {
  if (meta.period === null) return null;
  const parts = [`개찰 ${meta.period.fromKst} ~ ${meta.period.throughKst}`];
  const computed = meta.lineage.computedAt;
  if (computed !== null) {
    const at = Temporal.Instant.from(computed).toZonedDateTimeISO(KST);
    parts.push(`${pad(at.month)}-${pad(at.day)} ${pad(at.hour)}:${pad(at.minute)} 계산`);
  }
  parts.push('출처 eaT 개찰 결과');
  return parts.join(' · ');
}
