/** 홈 전국 현황판의 시험이 쓰는 응답 조각이다. 학교와 업체 이름, 수는 지어낸 것이다. 기준 시각은 2026-11-23(월) 10:42 KST다. */
import type {
  IntakeFeedGroup,
  IntakeFeedNoticeRow,
  IntakeFeedResultRow,
  IntakeRegionCounts,
  IntakeRegionsV1Response
} from '@/api/intake';

import {
  FIXTURE_SIDOS,
  sidoReference,
  sigunguReference,
  type FixtureSido
} from './national-regions';

export const AS_OF = '2026-11-23T01:42:00Z';
const BUILD_ID = '11111111-1111-4111-8111-111111111111';

type SidoWire = IntakeRegionsV1Response['sidos'][number];
type GivenCounts = Partial<IntakeRegionCounts>;

const FIELDS = ['notices', 'results', 'openings', 'opened'] as const;

export function countsOf(given: GivenCounts = {}): IntakeRegionCounts {
  return { notices: 0, results: 0, openings: 0, opened: 0, ...given };
}

function sumOf(all: readonly IntakeRegionCounts[]): IntakeRegionCounts {
  const total = (field: (typeof FIELDS)[number]) => all.reduce((sum, each) => sum + each[field], 0);
  return {
    notices: total('notices'),
    results: total('results'),
    openings: total('openings'),
    opened: total('opened')
  };
}

function fixtureSido(name: string): FixtureSido {
  const found = FIXTURE_SIDOS.find((sido) => sido.name === name);
  if (found === undefined) throw new Error(`시험 자료에 ${name}이(가) 없습니다.`);
  return found;
}

/** 시도 하나다. 적지 않은 시군구는 0건으로 실리고, 시도의 수는 시군구와 `unknown`의 합이다. */
export function sidoWire(
  name: string,
  sigungus: Readonly<Record<string, GivenCounts>> = {},
  unknown: GivenCounts = {}
): SidoWire {
  const sido = fixtureSido(name);
  const rows = sido.sigungus.map((sigungu) => ({
    sigungu: sigunguReference(sigungu),
    counts: countsOf(sigungus[sigungu[1]])
  }));
  const unknownSigungu = countsOf(unknown);
  return {
    sido: sidoReference(sido),
    shapeKeys: sido.shapeKeys,
    counts: sumOf([...rows.map(({ counts }) => counts), unknownSigungu]),
    sigungus: rows,
    unknownSigungu
  };
}

const META = {
  asOf: AS_OF,
  day: '2026-11-23',
  lineage: { notices: { buildId: BUILD_ID }, results: { buildId: BUILD_ID } },
  calculationVersion: 'intake-regions-v1'
} as IntakeRegionsV1Response['meta'];

/** 전국 수는 시도와 `unknownRegion`의 합이다. */
export function regionsResponse(
  sidos: readonly SidoWire[] = [],
  {
    unknown = {},
    nextOpening = null
  }: {
    readonly unknown?: GivenCounts;
    readonly nextOpening?: IntakeRegionsV1Response['nextOpening'];
  } = {}
): IntakeRegionsV1Response {
  const unknownRegion = countsOf(unknown);
  return {
    totals: sumOf([...sidos.map(({ counts }) => counts), unknownRegion]),
    sidos: [...sidos],
    unknownRegion,
    nextOpening,
    meta: META
  };
}

export function regionWire(sidoName: string, sigunguName: string | null) {
  const sido = fixtureSido(sidoName);
  const sigungu = sido.sigungus.find(([, name]) => name === sigunguName);
  return {
    sido: sidoReference(sido),
    sigungu: sigungu === undefined ? null : sigunguReference(sigungu)
  };
}

const base = {
  organization: { organizationId: '900', label: '새봄초등학교' },
  title: null,
  itemLabel: '육류',
  region: regionWire('경남', '김해시'),
  baseAmount: { amount: '4326580.00', currency: 'KRW' }
} as const;

export function noticeWire(input: Partial<IntakeFeedNoticeRow> = {}): IntakeFeedNoticeRow {
  return {
    ...base,
    auctionAttemptId: '101',
    closesAt: '2026-11-28T01:00:00Z',
    opensAt: '2026-11-28T02:00:00Z',
    ...input
  };
}

export function resultWire(input: Partial<IntakeFeedResultRow> = {}): IntakeFeedResultRow {
  return {
    ...base,
    auctionAttemptId: '201',
    openedAt: '2026-11-23T00:00:00Z',
    winner: { supplierPartyId: '7001', label: '주식회사 가나푸드' },
    awardedBidRate: { value: '88.1270', unit: 'percentage-points' },
    listCount: 167,
    ...input
  };
}

export function groupWire(
  kind: IntakeFeedGroup['kind'],
  arrivedAt: string,
  count: number
): IntakeFeedGroup {
  return kind === 'notices'
    ? { kind, arrivedAt, count, rows: [noticeWire()] }
    : { kind, arrivedAt, count, rows: [resultWire()] };
}
