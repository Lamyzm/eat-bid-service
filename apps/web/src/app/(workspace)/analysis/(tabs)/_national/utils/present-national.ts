/**
 * @module 책임: 전국 탭의 표시 모델을 만든다 — 머리 숫자, 시도 지도 칸과 범례, 시도 표, 시도마다 시군구 표, 넓은 창의 전국 지역 순위.
 * 50건 판정·사분위는 서버가 했고 여기서는 정렬과 글만 정한다. 숫자는 낙찰 공고(core9, #1108)이고, 서버가 낙찰 숫자를 싣지 않은 응답(배포
 * 중 옛 서버)이면 공고 수로 그린다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import type { NationalAreaRow, NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';

import {
  aboveFloorText,
  participantsText,
  splitAreaLabel,
  type AreaFigureText
} from '@/entities/area-figure/utils/area-figure';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { formatCount } from '@/shared/lib/number-format';

import type { SidoShapeView } from '@/app/(workspace)/analysis/(tabs)/_components/sido-map';
import { buildAreaDetailRoute, type AreaDetailRoute } from '@/routing/analysis';
import {
  legendOf,
  stepOf,
  type LegendStep
} from '@/app/(workspace)/analysis/(tabs)/_utils/map-steps';

/** 넓은 창 순위 판의 줄 수 상한이다. 판이 넓을수록 줄기로 나뉘어 더 많이 보이고, 좁으면 CSS가 앞 줄만 남긴다. */
const RANKING_ROWS = 60;

export interface AreaTableRow {
  readonly id: string;
  /** 시군구 표에서는 `김해시`, 시도 전체 줄은 `경남 전체`. */
  readonly name: string;
  readonly sido: string | null;
  /** 낙찰 공고 수다. */
  readonly auctionCount: number;
  readonly participants: AreaFigureText;
  readonly median: AreaFigureText;
  /** 그 지역 상세 화면이다(#930). 기간이 이어진다. */
  readonly href: AreaDetailRoute;
}

export interface SidoRowView {
  readonly id: string;
  readonly name: string;
  /** 낙찰 공고 수다. */
  readonly auctionCount: number;
  readonly participants: AreaFigureText;
  /** 시도 안 낙찰 공고의 낙찰 값 가운데다. */
  readonly median: AreaFigureText;
  /** 공고가 있는 시군구 수다. */
  readonly areaCount: number;
  readonly areas: readonly AreaTableRow[];
  readonly whole: AreaTableRow | null;
}

export interface NationalView {
  readonly total: number;
  /** `개찰 2025-12-17 ~ 2026-12-16`이다. 활성 build가 아직 없으면 null이다. */
  readonly basis: string | null;
  readonly shapes: readonly SidoShapeView[];
  readonly legend: readonly LegendStep[];
  readonly sidos: readonly SidoRowView[];
  /** 시도로 묶지 못한 지역 줄 수다(지도·시도 표 밖에 따로 말한다). */
  readonly ungroupedCount: number;
  readonly ranking: readonly AreaTableRow[];
}

/** 전국 탭 한 화면이다. 기간 칸 숫자는 기간마다 읽은 전국 응답의 공고 수다(못 읽은 기간은 빠진다). */
export interface NationalPage {
  readonly period: AnalysisPeriod;
  readonly periodCounts: readonly { readonly period: AnalysisPeriod; readonly count: number }[];
  readonly view: NationalView;
  /** 주소에 시도가 없을 때 먼저 펼칠 시도다 — 내 지역(공고 많은 첫 지역)의 시도. 사업장 지역을 모르면 null이고 공고 많은 시도를 편다. */
  readonly preferredSidoId: string | null;
}

const tooFewLast = (row: { readonly median: AreaFigureText }) =>
  row.median.kind === 'empty' ? 1 : 0;

function tableRow(row: NationalAreaRow, period: AnalysisPeriod): AreaTableRow {
  const name = splitAreaLabel(row.area.label, row.area.code);
  return {
    id: row.area.codeValueId,
    name: name.local ?? `${name.sido ?? ''} 전체`.trim(),
    sido: name.sido,
    auctionCount: row.awardedCount ?? row.auctionCount,
    participants: participantsText(row.participants),
    median: aboveFloorText(row.aboveFloorPp),
    href: buildAreaDetailRoute({ areaId: row.area.codeValueId, period })
  };
}

const byCount = (a: AreaTableRow, b: AreaTableRow) =>
  tooFewLast(a) - tooFewLast(b) || b.auctionCount - a.auctionCount;

export function presentNational(
  response: NationalAreasV1Response,
  period: AnalysisPeriod
): NationalView {
  const sidos = response.sidos
    .map((sido) => {
      const name =
        splitAreaLabel(sido.sido.label, sido.sido.code).sido ?? sido.sido.label ?? sido.sido.code;
      const areas = sido.areas
        .filter((row) => (row.awardedCount ?? row.auctionCount) > 0)
        .map((row) => tableRow(row, period))
        .toSorted(byCount);
      const wholeCount = sido.whole === null ? 0 : (sido.whole.awardedCount ?? sido.whole.auctionCount);
      return {
        id: sido.sido.codeValueId,
        name,
        auctionCount: sido.awarded?.count ?? sido.auctionCount,
        participants: participantsText(sido.participants),
        median:
          sido.awarded === undefined
            ? ({
                kind: 'empty',
                reason: `${customerStateCopy('cell.read-failed', { subject: '낙찰 값 가운데' }).title}.`
              } as const)
            : aboveFloorText(sido.awarded.aboveFloorPp),
        areaCount: areas.length,
        areas,
        whole: sido.whole === null || wholeCount === 0 ? null : tableRow(sido.whole, period),
        shapeKeys: sido.shapeKeys,
        quartile: sido.awarded?.quartile ?? sido.quartile
      };
    })
    .toSorted((a, b) => b.auctionCount - a.auctionCount);
  const meta = response.meta;
  return {
    total: response.awardedCount ?? meta.sampleCount,
    basis: meta.period === null ? null : `개찰 ${meta.period.fromKst} ~ ${meta.period.throughKst}`,
    shapes: sidos.map((sido) => ({
      id: sido.id,
      shapeKeys: sido.shapeKeys,
      step: stepOf(sido.quartile),
      label: `${sido.name}, 낙찰 공고 ${formatCount(sido.auctionCount)}`
    })),
    legend: legendOf(sidos),
    sidos: sidos.map(({ shapeKeys: _shapes, quartile: _quartile, ...row }) => row),
    ungroupedCount: response.ungrouped.length,
    ranking: sidos
      .flatMap((sido) => sido.areas)
      .toSorted(byCount)
      .slice(0, RANKING_ROWS)
  };
}
