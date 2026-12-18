/**
 * @module 책임: 심화 분석 지역 숫자의 서버 셈 규칙 — 표본 50건 하한 판정, 기초금액 칸 경계, 분포 구간 경계, 조건 칸의 "바꾸면 남는 건수" 조립,
 * 셈 규칙 판 — 을 한 곳에 소유한다.
 *
 * 세 화면(전국·지역 상세·내 지역)이 같은 판정을 써야 같은 지역의 숫자와 `–`가 화면마다 갈리지 않는다(ADR 0121 결정 1·2).
 */
import { canonicalDecimal, krw, type BidRate } from "@eatbid/domain";

import { percentagePointDifference, type PercentagePointDifference } from "../domain/percentage-point-difference";
import type {
  AreaAxisCounts,
  AreaBaseAmountBand,
  AreaBaseAmountBandBounds,
  AreaConditions,
  AreaFacetCountsRecord,
  AreaMedianSample,
  AreaPeriod,
} from "./area-market-reader";

/** 숫자를 내는 표본 하한이다. 공개 계약 `AREA_FIGURE_MIN_SAMPLE`과 같다(사장님 12-14 결정 8). */
export const AREA_FIGURE_MIN_SAMPLE = 50;

/**
 * 서버 셈 규칙의 판이다. 50건 하한·가운데값(짝수 표본은 가운데 둘의 정확한 평균을 저장 열 자릿수로 반올림)·조건 축·기초금액 칸·분포 구간
 * 가운데 하나라도 바꾸면 올린다(AGENTS 7). mart 자체의 판은 build 계보의 `calcVersion`이 따로 말한다.
 */
export const AREA_MARKET_CALCULATION_VERSION = "area-market-1";

/** 한 응답의 표 줄 상한이다. 공개 계약 `maxAreaTableRows`와 같다. */
export const AREA_TABLE_LIMIT = 5_000;
/** 내 성적의 투찰 줄 상한(업체 전체)이다. 공개 계약 `maxMyAreaBids`와 같다. */
export const AREA_PARTY_BID_LIMIT = 2_000;

export type AreaFigure<Value> =
  | { readonly kind: "value"; readonly value: Value; readonly count: number }
  | { readonly kind: "too-few"; readonly count: number };

/** 표본이 하한보다 적으면 값을 버린다. 화면이 숫자로 다시 가르지 않도록 판정은 여기 하나다. */
export function figureOf<Value>(sample: AreaMedianSample<Value>): AreaFigure<Value> {
  if (sample.value === null || sample.count < AREA_FIGURE_MIN_SAMPLE) return { kind: "too-few", count: sample.count };
  return { kind: "value", value: sample.value, count: sample.count };
}

const won = (amount: string) => krw(canonicalDecimal(amount, 2));

/** 기초금액 칸 경계다. 계약 `AREA_BASE_AMOUNT_BANDS`의 순서이고 근거(운영 분포)는 그 계약 주석이 적는다. */
export const AREA_BASE_AMOUNT_BANDS: readonly AreaBaseAmountBandBounds[] = [
  { band: "under-5m", min: won("0.00"), max: won("5000000.00") },
  { band: "5m-10m", min: won("5000000.00"), max: won("10000000.00") },
  { band: "10m-30m", min: won("10000000.00"), max: won("30000000.00") },
  { band: "30m-50m", min: won("30000000.00"), max: won("50000000.00") },
  { band: "50m-plus", min: won("50000000.00"), max: null },
];

export function baseAmountBandOf(band: AreaBaseAmountBand): AreaBaseAmountBandBounds {
  const found = AREA_BASE_AMOUNT_BANDS.find((bounds) => bounds.band === band);
  if (found === undefined) throw new TypeError(`Unknown base amount band ${band}`);
  return found;
}

/**
 * 분포 구간 경계(하한선과의 차, %p)다. 하한선 위 1%p까지는 0.05%p 칸, 그 위는 1·2·5%p에서 끊는다 — 낙찰 값이 하한선 바로 위에 몰려
 * 있어서다(운영 build 5284: 가운데 +0.08%p, 95% 지점 +4.98%p). 경계 n개면 구간은 n+1개다.
 */
export const AREA_DISTRIBUTION_EDGES: readonly PercentagePointDifference[] = [
  ...Array.from({ length: 21 }, (_, index) => (index * 5) / 100),
  2,
  5,
].map((value) => percentagePointDifference(value.toFixed(4)));

/**
 * 고운 분포 경계다(`bins=fine`, #1109). 하한선 위 0.3%p까지 0.01%p 칸이고 그 위는 한 칸이다 — 확정 시안 core9의 분포 그림이 0~+0.3%p를
 * 0.01%p 막대로 그리고 그 위는 `▲ 넘는 공고 N건`으로 접는다. 경계 31개라 구간은 32개로 응답 상한(32)과 같다.
 */
export const AREA_DISTRIBUTION_FINE_EDGES: readonly PercentagePointDifference[] = Array.from(
  { length: 31 },
  (_, index) => percentagePointDifference((index / 100).toFixed(4)),
);

export interface AreaToggle<Key> {
  readonly key: Key;
  readonly label: string | null;
  readonly applied: boolean;
  readonly ifToggled: number;
}

/**
 * 축 하나의 칸마다 "누르면 남는 건수"다. 켜진 칸을 누르면 그 축이 빠지고(`withoutAxis`), 꺼진 칸을 누르면 그 축이 그 값으로 바뀐다
 * (`count`). 고른 값이 그 기간에 한 번도 없으면 칸을 더해 사용자가 끌 수 있게 한다.
 */
function axisToggles<Key>(counts: AreaAxisCounts<Key>, selected: Key | null, same: (left: Key, right: Key) => boolean): AreaToggle<Key>[] {
  const toggles = counts.options.map((option) => {
    const applied = selected !== null && same(option.key, selected);
    return { key: option.key, label: option.label, applied, ifToggled: applied ? counts.withoutAxis : option.count };
  });
  if (selected !== null && !toggles.some((toggle) => toggle.applied)) {
    toggles.push({ key: selected, label: null, applied: true, ifToggled: counts.withoutAxis });
  }
  return toggles;
}

export interface AreaFacetsView {
  readonly periods: Readonly<Record<AreaPeriod, number>>;
  readonly awardMethods: readonly AreaToggle<bigint>[];
  readonly floorRates: readonly AreaToggle<BidRate>[];
  readonly items: readonly AreaToggle<bigint>[];
  readonly baseAmountBands: readonly (AreaToggle<AreaBaseAmountBand> & { readonly bounds: AreaBaseAmountBandBounds })[];
}

export function facetsOf(counts: AreaFacetCountsRecord, conditions: AreaConditions): AreaFacetsView {
  const bandCount = new Map(counts.baseAmountBands.options.map((option) => [option.key, option.count]));
  const selectedBand = conditions.baseAmountBand?.band ?? null;
  return {
    periods: counts.periods,
    awardMethods: axisToggles(counts.awardMethods, conditions.awardMethodId, (left, right) => left === right),
    floorRates: axisToggles(counts.floorRates, conditions.floorRate, (left, right) => left === right),
    items: axisToggles(counts.items, conditions.itemId, (left, right) => left === right),
    baseAmountBands: AREA_BASE_AMOUNT_BANDS.map((bounds) => {
      const applied = bounds.band === selectedBand;
      return {
        key: bounds.band,
        label: null,
        applied,
        ifToggled: applied ? counts.baseAmountBands.withoutAxis : bandCount.get(bounds.band) ?? 0,
        bounds,
      };
    }),
  };
}

/** 활성 build가 없을 때의 조건 칸이다. 칸은 기초금액 다섯만 있고 모두 0이다. */
export const EMPTY_FACET_COUNTS: AreaFacetCountsRecord = {
  periods: { "12m": 0, "6m": 0 },
  awardMethods: { options: [], withoutAxis: 0 },
  floorRates: { options: [], withoutAxis: 0 },
  items: { options: [], withoutAxis: 0 },
  baseAmountBands: { options: [], withoutAxis: 0 },
};
