/**
 * @module 책임: 지역 낙찰 점 그림의 자료를 만든다 — 지난 낙찰 점을 지금 조건(하한율·기초금액 범위)으로 거르고, 표본이 50건 아래면 그림 대신
 * 공고 표 줄을 낸다. 가운데 값은 서버 요약이 센 것만 쓴다.
 */
import type {
  AreaOrganizationsV1Response,
  AreaSummaryV1Response,
  AwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';

import { tooFewReason } from '@/entities/area-figure/utils/area-figure';
import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { formatPercentPointDelta } from '@/shared/lib/number-format';

import { dayText } from '@/app/(workspace)/analysis/areas/[eligibilityAreaId]/_utils/area-dates';
import { awardAxis, type AwardAxis, type AwardDotSource } from './award-dots';

export interface FewAwardRow {
  readonly auctionId: string;
  readonly dateText: string;
  readonly schoolName: string;
  readonly gapText: string;
}

export type AwardsView =
  | {
      readonly kind: 'dots';
      readonly axis: AwardAxis;
      readonly awards: readonly AwardDotSource[];
      readonly medianPp: string | null;
    }
  | { readonly kind: 'too-few'; readonly reason: string; readonly rows: readonly FewAwardRow[] }
  | { readonly kind: 'unread' };

/** 금액 십진 글을 전(1/100원) 정수로 바꾼다. Number를 거치지 않아 큰 금액의 끝자리가 흔들리지 않는다. */
const cents = (amount: string) => {
  const [whole = '0', fraction = ''] = amount.split('.');
  return BigInt(`${whole}${fraction.padEnd(2, '0').slice(0, 2)}`);
};

/**
 * 낙찰 점을 지금 조건으로 거른다. 점 조회는 기간만 받으므로 하한율·기초금액 범위는 여기서 요약과 같은 규칙으로 자른다 — 하한율이 같은
 * 공고, 기초금액이 칸의 아래 끝 이상·위 끝 미만인 공고. 값을 관측하지 못한 공고는 그 조건이 켜지면 빠진다(서버 요약과 같다).
 */
export function filterAwardPoints(
  points: AwardPointsV1Response['points'],
  summary: AreaSummaryV1Response
): AwardPointsV1Response['points'] {
  const floor = summary.facets.floorRates.find((row) => row.applied)?.floorRate.value ?? null;
  const band = summary.facets.baseAmountBands.find((row) => row.applied) ?? null;
  return points.filter((point) => {
    if (floor !== null && point.floorRate?.value !== floor) return false;
    if (band === null) return true;
    if (point.baseAmount === null) return false;
    const amount = cents(point.baseAmount.amount);
    if (amount < cents(band.min.amount)) return false;
    return band.max === null || amount < cents(band.max.amount);
  });
}

/** 점 그림을 그릴 수 없는 지역(표본 50건 아래)의 공고 표 줄이다. 최근 개찰 순. */
function fewRows(
  points: AwardPointsV1Response['points'],
  schools: ReadonlyMap<string, string>
): FewAwardRow[] {
  return points
    .toSorted((a, b) => b.openedAt.localeCompare(a.openedAt))
    .map((point) => ({
      auctionId: point.auctionId,
      dateText: dayText(point.openedAt),
      schoolName: schools.get(point.organizationId) ?? '학교 이름 없음',
      gapText: formatPercentPointDelta(point.aboveFloorPp.value)
    }));
}

export function presentAwards(input: {
  readonly summary: AreaSummaryV1Response;
  readonly points: AwardPointsV1Response | null;
  readonly organizations: AreaOrganizationsV1Response | null;
}): AwardsView {
  const { summary, points } = input;
  const range = summary.meta.period;
  if (points === null || range === null) return { kind: 'unread' };
  const schools = new Map(
    (input.organizations?.rows ?? []).map((row) => [
      row.organizationId,
      row.label ?? '학교 이름 없음'
    ])
  );
  const filtered = filterAwardPoints(points.points, summary);
  const median = summary.summary.aboveFloorPp;
  if (median.kind === 'too-few')
    return {
      kind: 'too-few',
      reason: tooFewReason(median.count, '그림'),
      rows: fewRows(filtered, schools)
    };
  return {
    kind: 'dots',
    axis: awardAxis(range.fromKst, range.throughKst),
    medianPp: median.value.value,
    awards: filtered.map((point) => ({
      auctionId: point.auctionId,
      at: instantMilliseconds(point.openedAt),
      gapPp: point.aboveFloorPp.value,
      dateText: dayText(point.openedAt),
      gapText: formatPercentPointDelta(point.aboveFloorPp.value),
      schoolName: schools.get(point.organizationId) ?? '학교 이름 없음'
    }))
  };
}
