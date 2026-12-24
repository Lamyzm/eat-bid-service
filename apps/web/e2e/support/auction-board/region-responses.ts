/**
 * @module 책임: 공고 상세의 지역 낙찰률(#1183)이 읽는 분포, 달마다 값, 지역과 품목 선택지를 지어낸 자료로 답하는 브라우저 시험 전용 응답기다. 조건을 넓히고 좁히면 건수가
 * 그 방향으로 달라진다.
 */
import {
  analysisDistributionV1ResponseSchema,
  analysisItemOptionsV1ResponseSchema,
  analysisMonthlyV1ResponseSchema,
  analysisRegionOptionsV1ResponseSchema,
  analysisV1Operations
} from '@eatbid/contracts/api/v1/analysis';
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import { minutesFromNow, regionRates } from './world';

const SIDO_SCHEME = 'eat:auction-location-sido';
const SIGUNGU_SCHEME = 'eat:auction-location-sigungu';
export const SIDO = { codeValueId: '41', code: '48', scheme: SIDO_SCHEME, label: '경남' } as const;
export const SIGUNGU = {
  codeValueId: '43',
  code: '48250',
  scheme: SIGUNGU_SCHEME,
  label: '김해시'
} as const;

const SIDO_SHARES: readonly (readonly [string, string, number])[] = [
  ['11', '서울', 1.3],
  ['26', '부산', 0.74],
  ['27', '대구', 0.42],
  ['28', '인천', 0.35],
  ['30', '대전', 0.21],
  ['31', '울산', 0.18],
  ['41', '경기', 1.62],
  ['51', '강원', 0.26],
  ['43', '충북', 0.3],
  ['44', '충남', 0.38],
  ['52', '전북', 0.29],
  ['47', '경북', 0.44],
  ['50', '제주', 0.05]
];
const SIGUNGU_SHARES: readonly (readonly [string, string, number])[] = [
  ['48120', '창원시', 0.31],
  ['48170', '진주시', 0.14],
  ['48310', '거제시', 0.09],
  ['48330', '양산시', 0.13],
  ['48880', '거창군', 0.02]
];

const rate = (value: number, digits = 4) =>
  ({ value: value.toFixed(digits), unit: 'percentage-points' }) as const;
const lineage = () => ({
  buildId: '88',
  sourceReleaseId: null,
  calcVersion: 'round-v3',
  computedAt: minutesFromNow(-40),
  coverage: null,
  regionScheme: null
});

/** 육류에 견준 품목마다의 크기다. 우유류는 한 건도 없는 품목이다. */
const ITEM_SHARES: Readonly<Record<string, number>> = {
  육류: 1,
  가금류: 0.12,
  농산물: 0.6,
  수산물: 0.42,
  가공식품: 0.71,
  김치류: 0.17,
  곡류: 0.08
};

/** 조건이 좁을수록 건수가 준다. 어느 조건이 걸렸는지 숫자로 보이게 하려는 것이라 실제 비율은 아니다. */
function regionCount(query: URLSearchParams): number {
  let count = 3_321 * shareOf(query);
  if (query.has('listCountMin') || query.has('listCountMax')) count = Math.round(count * 0.41);
  if (query.has('baseAmountNear')) count = Math.round(count * 0.37);
  const items = query.getAll('items');
  count *=
    items.length === 0 ? 3.1 : items.reduce((sum, item) => sum + (ITEM_SHARES[item] ?? 0), 0);
  const days = (Date.parse(query.get('to')!) - Date.parse(query.get('from')!)) / 86_400_000;
  return Math.round((count * days) / 365);
}

function regionSample({ searchParams }: URL): readonly number[] {
  return regionRates(regionCount(searchParams), Number(searchParams.get('floorRate')));
}

/** 경남에 견준 그 지역의 크기다. */
function shareOf(query: URLSearchParams): number {
  if (query.get('comparisonScope') === 'national') return 7.54;
  const id = query.get('comparisonRegionCodeValueId');
  if (id === SIGUNGU.codeValueId) return 0.12;
  const [, , share = 1] =
    [...SIDO_SHARES, ...SIGUNGU_SHARES].find(([code]) => id === `9${code}`) ?? [];
  return share;
}

function withQuery(url: URL, change: (query: URLSearchParams) => void): number {
  const query = new URLSearchParams(url.searchParams);
  change(query);
  return regionCount(query);
}

function regionOptionsResponse(url: URL) {
  const area = (scheme: string) => (id: string) =>
    withQuery(url, (query) => {
      query.set('comparisonScope', 'region');
      query.set('comparisonRegionScheme', scheme);
      query.set('comparisonRegionCodeValueId', id);
    });
  const others = (shares: typeof SIDO_SHARES, scheme: string) =>
    shares.map(([code, label]) => ({
      region: { codeValueId: `9${code}`, code, scheme, label },
      count: area(scheme)(`9${code}`)
    }));
  return analysisRegionOptionsV1ResponseSchema.parse({
    selectedRegion: null,
    sidoCounts: [
      ...others(SIDO_SHARES, SIDO_SCHEME),
      { region: SIDO, count: area(SIDO_SCHEME)(SIDO.codeValueId) }
    ],
    sigunguCounts:
      url.searchParams.get('sido') === SIDO.codeValueId
        ? [
            ...others(SIGUNGU_SHARES, SIGUNGU_SCHEME),
            { region: SIGUNGU, count: area(SIGUNGU_SCHEME)(SIGUNGU.codeValueId) }
          ]
        : [],
    regionUnobservedCount: 12,
    meta: { observationBuild: lineage() }
  });
}

function itemOptionsResponse(url: URL) {
  const countOf = (item: string | null) =>
    withQuery(url, (query) => {
      query.delete('items');
      query.delete('itemUnknown');
      if (item !== null) query.append('items', item);
    });
  return analysisItemOptionsV1ResponseSchema.parse({
    itemCounts: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: countOf(item) })),
    itemUnknownCount: 31,
    itemTotalCount: countOf(null),
    meta: { observationBuild: lineage() }
  });
}

const quantile = (sorted: readonly number[], share: number) =>
  sorted.length === 0
    ? null
    : rate(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!);

function distributionResponse(url: URL) {
  const rates = regionSample(url).toSorted((a, b) => a - b);
  const from = Number(url.searchParams.get('floorRate')) - 2.2;
  const below = url.searchParams.get('below');
  const bins = Array.from({ length: 64 }, (_unused, index) => {
    const low = Number((from + index * 0.1).toFixed(1));
    const high = Number((from + (index + 1) * 0.1).toFixed(1));
    return {
      from: rate(low),
      to: rate(high),
      targetCount: 0,
      comparisonCount: rates.filter((value) => value >= low && value < high).length
    };
  });
  const counted = bins.reduce((sum, bin) => sum + bin.comparisonCount, 0);
  const summary = (values: readonly number[]) => ({
    median: quantile(values, 0.5),
    belowCount: below === null ? null : values.filter((value) => value < Number(below)).length
  });
  return analysisDistributionV1ResponseSchema.parse({
    rateBasis: 'base',
    bins,
    targetOutside: { below: 0, above: 0 },
    comparisonOutside: {
      below: rates.filter((value) => value < from).length,
      above: rates.length - counted - rates.filter((value) => value < from).length
    },
    targetSummary: summary([]),
    comparisonSummary: summary(rates),
    meta: { targetTotal: 0, comparisonTotal: rates.length, build: lineage() }
  });
}

function monthlyResponse(url: URL) {
  const query = url.searchParams;
  const start = query.get('from')!;
  const end = query.get('to')!;
  const total = regionSample(url).length;
  const months: string[] = [];
  for (let month = start.slice(0, 7); month <= end.slice(0, 7); ) {
    months.push(month);
    const [year, number] = month.split('-').map(Number) as [number, number];
    month = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
  }
  let left = total;
  const none = { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null };
  const rows = months.map((month, index) => {
    // 달마다의 건수를 더하면 분포의 건수와 같다.
    const count =
      index === months.length - 1
        ? left
        : Math.min(left, Math.round((total / months.length) * (0.7 + ((index * 37) % 11) / 18)));
    left -= count;
    const values = regionRates(
      count,
      Number(query.get('floorRate')),
      ((index * 29) % 7) / 30
    ).toSorted((a, b) => a - b);
    const last = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)
    ).toISOString();
    return {
      month,
      from: index === 0 ? start : `${month}-01`,
      through: index === months.length - 1 ? end : last.slice(0, 10),
      target: none,
      comparison:
        values.length === 0
          ? none
          : {
              count: values.length,
              mean: rate(values.reduce((sum, value) => sum + value, 0) / values.length),
              p10: quantile(values, 0.1),
              p25: quantile(values, 0.25),
              p50: quantile(values, 0.5),
              p75: quantile(values, 0.75),
              p90: quantile(values, 0.9)
            }
    };
  });
  return analysisMonthlyV1ResponseSchema.parse({
    rateBasis: 'base',
    months: rows,
    meta: {
      targetTotal: 0,
      comparisonTotal: rows.reduce((sum, row) => sum + row.comparison.count, 0),
      build: lineage()
    }
  });
}

export function regionResponse(url: URL): Response | undefined {
  switch (url.pathname) {
    case analysisV1Operations.findDistribution.openApiPath:
      return Response.json(distributionResponse(url));
    case analysisV1Operations.findMonthly.openApiPath:
      return Response.json(monthlyResponse(url));
    case analysisV1Operations.findRegionOptions.openApiPath:
      return Response.json(regionOptionsResponse(url));
    case analysisV1Operations.findItemOptions.openApiPath:
      return Response.json(itemOptionsResponse(url));
    default:
      return undefined;
  }
}
