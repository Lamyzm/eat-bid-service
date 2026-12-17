/**
 * @module 책임: 지역 상세 조건 판(기간·하한율·기초금액 범위, 한 줄 목록 꼴)의 줄과 칩 글을 서버 `facets`의 "바꾸면 남는 건수"로 만든다.
 * 화면이 건수를 다시 세지 않는다(PDR-0032 결정 13).
 */
import type { AreaFacets, AreaSummaryV1Response } from '@eatbid/contracts/api/v1/analysis';

import { ANALYSIS_PERIOD_LABEL } from '@/shared/lib/analysis-search';
import { formatValuePercent } from '@/shared/lib/number-format';

import type { AreaSearch } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/area-search';

export interface ConditionRowModel {
  readonly value: string;
  readonly label: string;
  readonly count: number;
  readonly checked: boolean;
}

export interface ConditionsView {
  /** 칩 글 `지난 12달 · 하한율 90%`다. */
  readonly label: string;
  /** 기본(지난 12달·조건 없음)에서 벗어났는가. */
  readonly changed: boolean;
  readonly periods: readonly ConditionRowModel[];
  readonly floorRates: readonly ConditionRowModel[];
  readonly bands: readonly ConditionRowModel[];
  readonly sampleCount: number;
}

const BAND_LABEL: Record<AreaFacets['baseAmountBands'][number]['band'], string> = {
  'under-5m': '500만 원 미만',
  '5m-10m': '500만~1,000만 원',
  '10m-30m': '1,000만~3,000만 원',
  '30m-50m': '3,000만~5,000만 원',
  '50m-plus': '5,000만 원 이상'
};

/** 축 하나의 줄이다. 맨 앞 `전체` 줄은 그 축을 빼면 남는 건수다(켜진 칸을 누르면 빠지는 수와 같다). */
function axisRows(
  rows: readonly {
    readonly value: string;
    readonly label: string;
    readonly applied: boolean;
    readonly ifToggled: number;
  }[],
  sampleCount: number
): ConditionRowModel[] {
  const applied = rows.find((row) => row.applied);
  return [
    {
      value: '',
      label: '전체',
      count: applied?.ifToggled ?? sampleCount,
      checked: applied === undefined
    },
    ...rows.map((row) => ({
      value: row.value,
      label: row.label,
      count: row.applied ? sampleCount : row.ifToggled,
      checked: row.applied
    }))
  ];
}

export function presentConditions(
  summary: AreaSummaryV1Response,
  search: AreaSearch
): ConditionsView {
  const { facets } = summary;
  const sampleCount = summary.meta.sampleCount;
  const floor = facets.floorRates.find((row) => row.applied);
  const band = facets.baseAmountBands.find((row) => row.applied);
  const label = [
    ANALYSIS_PERIOD_LABEL[search.period],
    floor === undefined
      ? null
      : `하한율 ${formatValuePercent(floor.floorRate.value).replace(/\.0+%$/, '%')}`,
    band === undefined ? null : BAND_LABEL[band.band]
  ]
    .filter((part) => part !== null)
    .join(' · ');
  return {
    label,
    changed: search.period !== '12m' || floor !== undefined || band !== undefined,
    periods: facets.periods.map((row) => ({
      value: row.period,
      label: ANALYSIS_PERIOD_LABEL[row.period],
      count: row.count,
      checked: row.period === search.period
    })),
    floorRates: axisRows(
      facets.floorRates.map((row) => ({
        value: row.floorRate.value,
        label: formatValuePercent(row.floorRate.value),
        applied: row.applied,
        ifToggled: row.ifToggled
      })),
      sampleCount
    ),
    bands: axisRows(
      facets.baseAmountBands.map((row) => ({
        value: row.band,
        label: BAND_LABEL[row.band],
        applied: row.applied,
        ifToggled: row.ifToggled
      })),
      sampleCount
    ),
    sampleCount
  };
}
