/**
 * 지역 상세의 합성 표본이다. 김해시 제한(시안 core9 region, 2026-11-24 되감기)의 규모를 따른다 — 지난 12달 낙찰 공고 수백 건이 하한선 바로
 * 위에 몰리고, 하한율은 90%와 88% 둘, 학교 서른 곳, 낙찰 업체 스무 곳. 지역 요약·분포·내 성적은 심화 분석 세 탭 표본
 * (`(tabs)/__fixtures__/areas.ts`)을 그대로 쓰고, 여기는 지역 상세만 읽는 넷(낙찰 점·학교 표·낙찰 업체 표·조건 칸·달마다)을 더한다.
 * 업체 이름은 시안의 합성 실명 꼴이다.
 */
import type {
  AreaDistributionV1Response,
  AreaOrganizationsV1Response,
  AreaSummaryV1Response,
  AreaWinnersV1Response,
  AwardPointsV1Response
} from '@eatbid/contracts/api/v1/analysis';
import { Temporal } from '@eatbid/domain';

import {
  areaDistributionFixture,
  areaMeta,
  areaSummaryFixture,
  GIMHAE_ID
} from '@/app/(workspace)/analysis/(tabs)/__fixtures__/areas';

type Period = '12m' | '6m';

const SCHOOLS =
  '어방초등학교|김해신명초등학교|김해율하유치원|월산중학교|김해한일여자고등학교|장유유치원|가야중학교|관동초등학교|김해모산초등학교|김해생명과학고등학교|김해율산초등학교|분성초등학교|신문초등학교|주동유치원|경운초등학교|김해여자중학교|동해중학교|진영제일고등학교|삼계초등학교|내동중학교'.split(
    '|'
  );

const WINNERS =
  '푸드메이트|한수유통|가나푸드|해솔푸드|엘림|아주푸드|기록푸드|온누리|용푸드|호야축산|농업회사법인 (주)태백축산|더클래식|다온식품|새벽농산|청솔푸드|바른유통'.split(
    '|'
  );

/** 같은 표본이 늘 같도록 씨앗을 받는 의사 난수(0~1)다. 줄 번호를 그대로 쓰면 날짜와 값이 함께 움직여 점이 비스듬한 격자로 찍힌다. */
export function seeded(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** 하한선 위 %p다. 대부분 하한선 바로 위(지수 꼴, 가운데 약 +0.04%p)에 몰리고 3%만 +0.3~1.5%p로 멀리 떨어진다. */
function gapOf(index: number): string {
  const r = seeded(index * 3 + 1);
  if (r < 0.03) return (0.3 + (r / 0.03) * 1.2).toFixed(4);
  return Math.min(0.29, -Math.log(1 - seeded(index * 3 + 2)) * 0.055).toFixed(4);
}

/** 남해군 제한은 12달 공고가 35건이라 숫자를 내지 않는 지역이다(세 탭 표본과 같은 id). */
export const NAMHAE_ID = '4911';
/** 지난 12달 공고가 한 건도 없는 지역이다(지역 상세 빈 화면). 세 탭 표본에는 없는 id다. */
export const EMPTY_AREA_ID = '4999';

const AWARDS_12M: Readonly<Record<string, number>> = { [GIMHAE_ID]: 320, [NAMHAE_ID]: 30 };
const awardCount = (id: string, period: Period) => {
  const full = AWARDS_12M[id] ?? 80;
  return period === '12m' ? full : Math.round(full / 2);
};

/** 지역 낙찰 점이다. 12달이면 2025-11-25 ~ 2026-11-24, 6달이면 뒤 절반. */
export function areaAwardPointsFixture(
  id: string,
  period: Period = '12m'
): AwardPointsV1Response | null {
  if (areaSummaryFixture(id, period) === null && id !== EMPTY_AREA_ID) return null;
  const total = id === EMPTY_AREA_ID ? 0 : awardCount(id, period);
  const start = Temporal.Instant.from('2025-11-25T01:00:00Z').add({
    hours: period === '12m' ? 0 : 182 * 24
  });
  const spanDays = period === '12m' ? 364 : 182;
  const points = Array.from({ length: total }, (_unused, index) => {
    const day = Math.floor(seeded(index * 7 + 5) * spanDays);
    const at = start.add({ hours: day * 24 });
    return {
      auctionId: String(70_000 + index),
      organizationId: String(9_000 + (index % SCHOOLS.length)),
      openedAt: at.toString(),
      aboveFloorPp: { value: gapOf(index), unit: 'percentage-points' as const },
      baseAmount: { amount: `${2_000_000 + (index % 9) * 3_500_000}.00`, currency: 'KRW' as const },
      floorRate: {
        value: index % 5 === 0 ? '88.000' : '90.000',
        unit: 'percentage-points' as const
      }
    };
  });
  return {
    points,
    facets: {
      periods: [
        { period: '12m', count: awardCount(id, '12m') },
        { period: '6m', count: awardCount(id, '6m') }
      ],
      floorRate: null,
      baseAmount: null
    },
    meta: {
      lineage: areaMeta(period, total).lineage,
      period: areaMeta(period, total).period,
      sampleCount: total
    }
  };
}

export function areaOrganizationsFixture(
  id: string,
  period: Period = '12m'
): AreaOrganizationsV1Response | null {
  const summary = areaSummaryFixture(id, period);
  if (summary === null) return null;
  const rows = id === GIMHAE_ID ? SCHOOLS : SCHOOLS.slice(0, 4);
  return {
    area: summary.area,
    rows: rows.map((label, index) => ({
      organizationId: String(9_000 + index),
      label,
      auctionCount: 30 - index,
      awardedCount: 28 - index,
      lastOpenedAt: `2026-11-${String(23 - (index % 20)).padStart(2, '0')}T01:00:00Z`,
      openCount: index % 4 === 2 ? 2 : 0
    })),
    meta: summary.meta
  };
}

/**
 * 낙찰 업체 표다. 넷째 줄(`supplierPartyId` 4200)은 등록 사업장 표본(사업장 N곳 계정)의 첫 연결 업체와 같은 id라 화면이 `내 사업장` 표지를
 * 단다(그 줄을 빼지 않는다).
 */
export function areaWinnersFixture(
  id: string,
  period: Period = '12m'
): AreaWinnersV1Response | null {
  const summary = areaSummaryFixture(id, period);
  if (summary === null) return null;
  return {
    area: summary.area,
    rows: WINNERS.map((label, index) => ({
      supplierPartyId: index === 3 ? '4200' : String(500 + index),
      label: index === 3 ? '오뚜기축산' : label,
      wonCount: 31 - index,
      lastWonAt: '2026-11-20T01:00:00Z'
    })),
    meta: summary.meta
  };
}

/**
 * 지역 상세 조건 칸(하한율 90·88)을 더하고 고른 조건을 반영한 요약이다. 세 탭 표본은 조건 칸이 비어 있다. 조건을 걸면 공고 수가 줄고,
 * 기초금액 범위 하나만 걸었을 때 50건 아래가 되는 칸(5,000만 원 이상)이 있어 `–` 갈래를 볼 수 있다.
 */
export function areaSummaryWithConditions(
  id: string,
  query: {
    readonly period: Period;
    readonly floorRate: string | null;
    readonly band: string | null;
  }
): AreaSummaryV1Response | null {
  if (id === EMPTY_AREA_ID) return emptyAreaSummary(query.period);
  const base = areaSummaryFixture(id, query.period);
  if (base === null) return null;
  const all = base.summary.auctionCount;
  const floorShare = { '90.000': 0.8, '88.000': 0.2 } as const;
  const bandShare = [0.3, 0.25, 0.25, 0.15, 0.03] as const;
  const floorPart =
    query.floorRate === null ? 1 : (floorShare[query.floorRate as keyof typeof floorShare] ?? 0);
  const bandIndex = base.facets.baseAmountBands.findIndex((row) => row.band === query.band);
  const bandPart = bandIndex === -1 ? 1 : (bandShare[bandIndex] ?? 0);
  const count = Math.round(all * floorPart * bandPart);
  const figure =
    count < 50
      ? { kind: 'too-few' as const, count }
      : base.summary.aboveFloorPp.kind === 'value'
        ? { ...base.summary.aboveFloorPp, count }
        : base.summary.aboveFloorPp;
  return {
    ...base,
    summary: {
      ...base.summary,
      auctionCount: count,
      organizationCount: Math.max(1, Math.round(count / 9)),
      aboveFloorPp: figure,
      participants: count < 50 ? { kind: 'too-few', count } : base.summary.participants
    },
    facets: {
      ...base.facets,
      floorRates: (['90.000', '88.000'] as const).map((value) => ({
        floorRate: { value, unit: 'percentage-points' as const },
        applied: query.floorRate === value,
        ifToggled:
          query.floorRate === value
            ? Math.round(all * bandPart)
            : Math.round(all * floorShare[value] * bandPart)
      })),
      baseAmountBands: base.facets.baseAmountBands.map((row, index) => ({
        ...row,
        applied: query.band === row.band,
        ifToggled:
          query.band === row.band
            ? Math.round(all * floorPart)
            : Math.round(all * floorPart * (bandShare[index] ?? 0))
      }))
    },
    meta: { ...base.meta, sampleCount: count }
  };
}

/** 세 탭 분포 표본에 달마다 숫자(13칸, 학기 초에 몰림)를 더한다. */
export function areaDistributionWithMonths(
  id: string,
  period: Period = '12m'
): AreaDistributionV1Response | null {
  const base = areaDistributionFixture(id, period);
  if (base === null) return null;
  const months = period === '12m' ? 13 : 7;
  const startYear = period === '12m' ? 2025 : 2026;
  const startMonth = period === '12m' ? 11 : 5;
  const shape = [16, 22, 145, 137, 150, 135, 142, 46, 119, 143, 144, 97, 30];
  return {
    ...base,
    months: Array.from({ length: months }, (_unused, index) => {
      const month0 = startMonth - 1 + index;
      const year = startYear + Math.floor(month0 / 12);
      const month = (month0 % 12) + 1;
      const count = shape[(index + (period === '12m' ? 0 : 6)) % shape.length] ?? 0;
      return {
        month: `${year}-${String(month).padStart(2, '0')}`,
        auctionCount: count,
        aboveFloorPp:
          count < 20
            ? { kind: 'too-few' as const, count }
            : {
                kind: 'value' as const,
                value: {
                  value: (0.03 + (index % 4) * 0.008).toFixed(4),
                  unit: 'percentage-points' as const
                },
                count
              }
      };
    })
  };
}

/** 공고 0건 지역의 요약이다. 김해시 요약의 꼴에 의령군 이름과 0을 넣는다. */
function emptyAreaSummary(period: Period): AreaSummaryV1Response | null {
  const base = areaSummaryFixture(GIMHAE_ID, period);
  if (base === null) return null;
  return {
    ...base,
    area: {
      ...base.area,
      area: { ...base.area.area, codeValueId: EMPTY_AREA_ID, code: '15666', label: '경남/의령군' }
    },
    summary: {
      auctionCount: 0,
      organizationCount: 0,
      aboveFloorPp: { kind: 'too-few', count: 0 },
      participants: { kind: 'too-few', count: 0 },
      belowFloor: { kind: 'too-few', count: 0 },
      jointAreaCount: 0,
      withWholeSidoCount: 0
    },
    facets: {
      ...base.facets,
      periods: [
        { period: '12m', count: 0 },
        { period: '6m', count: 0 }
      ],
      baseAmountBands: base.facets.baseAmountBands.map((row) => ({ ...row, ifToggled: 0 }))
    },
    meta: { ...base.meta, sampleCount: 0 }
  };
}
