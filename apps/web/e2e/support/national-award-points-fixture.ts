/**
 * @module 책임: 학교 상세 지난 공고 그림의 전국 낙찰 옅은 점(`listNationalAwardPoints`)을 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다. 합성 공고 300건이 2026년에 고르게 깔리고, 공고마다 품목 칸 하나와 참가제한지역 하나를 갖는다. 전체 수(`sampleCount`)는
 * 점 수의 네 배라 화면이 늘 "몇 건 중 몇 건 표시"를 말하게 한다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import {
  nationalAwardPointsV1Operations,
  nationalAwardPointsV1ResponseSchema,
  type AwardItemKey
} from '@eatbid/contracts/api/v1/analysis';

const POINT_COUNT = 300;
/** 표본 배율이다. 전체 수 = 걸린 점 × 이 값. */
const SAMPLE_SCALE = 4;
const TOKENS = [...AUCTION_ITEM_ATOMS, 'unrestricted'] as const;
/** 심화 분석 지역 fixture(`analysis/(tabs)/__fixtures__/areas.ts`)의 경남 전체·김해·양산·창원과 서울 강남의 id다. */
const AREA_IDS = ['4900', '4901', '4903', '4904', '1001'] as const;
const YEAR_START_MS = Date.UTC(2026, 0, 1, 2);
const DAY_MS = 86_400_000;

interface Seed {
  readonly at: number;
  readonly pp: number;
  readonly token: (typeof TOKENS)[number];
  readonly area: (typeof AREA_IDS)[number];
}

const SEEDS: readonly Seed[] = Array.from({ length: POINT_COUNT }, (_unused, index) => ({
  at: YEAR_START_MS + Math.floor((index * 345) / POINT_COUNT) * DAY_MS,
  // 하한선 바로 위(0)부터 +0.49%p까지 고르게 깔고, 몇 점은 하한선 아래(하한미달 띠)에 둔다.
  pp: index % 97 === 0 ? -0.01 : ((index * 37) % 50) / 100,
  token: TOKENS[index % TOKENS.length] ?? 'unrestricted',
  area: AREA_IDS[index % AREA_IDS.length] ?? '4901'
}));

const ppText = (value: number) => ({
  value: value.toFixed(4),
  unit: 'percentage-points' as const
});
const keyOf = (token: Seed['token']): AwardItemKey =>
  token === 'unrestricted' ? { kind: 'unrestricted' } : { kind: 'atom', atom: token };
const isoOf = (at: number) => new Date(at).toISOString().replace('.000Z', 'Z');
const monthOf = (at: number) => isoOf(at + 9 * 3_600_000).slice(0, 7);

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function respond(url: URL): Response {
  const params = url.searchParams;
  const period = params.get('period') === '6m' ? '6m' : '12m';
  const from = period === '6m' ? Date.UTC(2026, 5, 14) : Date.UTC(2025, 11, 14);
  const areas = params.getAll('area');
  const atoms = params.getAll('items');
  const unrestricted = params.get('itemUnrestricted');
  const monthly = params.getAll('include').includes('monthly');
  // 품목 거름만 뺀 조건(기간·지역)이다. 품목 칸 건수와 달별 가운데는 이 위에서 센다(계약 주석).
  const base = SEEDS.filter(
    (seed) => seed.at >= from && (areas.length === 0 || areas.includes(seed.area))
  );
  const itemFiltered = atoms.length > 0 || unrestricted !== null;
  const picked = base.filter(
    (seed) =>
      !itemFiltered ||
      (seed.token === 'unrestricted'
        ? unrestricted !== null
        : unrestricted !== 'only' && atoms.includes(seed.token))
  );
  const body = {
    points: picked.map((seed) => ({ openedAt: isoOf(seed.at), aboveFloorPp: ppText(seed.pp) })),
    facets: {
      items: TOKENS.map((token) => ({
        item: keyOf(token),
        count: base.filter((seed) => seed.token === token).length * SAMPLE_SCALE
      }))
    },
    monthly: monthly
      ? TOKENS.flatMap((token) => {
          const months = new Map<string, number[]>();
          for (const seed of base.filter((row) => row.token === token)) {
            const month = monthOf(seed.at);
            months.set(month, [...(months.get(month) ?? []), seed.pp]);
          }
          return [...months.entries()].map(([month, values]) => ({
            item: keyOf(token),
            month,
            medianAboveFloorPp: ppText(Math.round(median(values) * 10_000) / 10_000),
            count: values.length
          }));
        })
      : null,
    meta: {
      lineage: {
        buildId: '91',
        sourceReleaseId: null,
        calcVersion: 'eligibility-round-v1',
        computedAt: '2026-12-13T21:00:00Z',
        coverage: 'unknown',
        regionScheme: 'eat:eligibility-area'
      },
      period: {
        period,
        fromKst: period === '6m' ? '2026-06-14' : '2025-12-14',
        throughKst: '2026-12-13'
      },
      sampleCount: picked.length * SAMPLE_SCALE
    }
  };
  return Response.json(nationalAwardPointsV1ResponseSchema.parse(body));
}

/** 전국 낙찰 점 조회면 답하고, 아니면 undefined를 돌려 다음 응답기로 넘긴다. */
export function nationalAwardPointsResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  if (url.pathname !== nationalAwardPointsV1Operations.listNationalAwardPoints.openApiPath)
    return undefined;
  return respond(url);
}
