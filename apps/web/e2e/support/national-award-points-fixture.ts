/**
 * @module 책임: 학교 상세 지난 공고 그림의 전국 낙찰 옅은 점(`listNationalAwardPoints`)을 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다. 합성 낙찰 48,000건이 한 해에 깔리고(학기 초·2학기 초가 몰림), 품목 칸은 운영처럼 육류·농산물이 많고 우유류가 적으며
 * 23%는 품목 제한 없는 공고다. 하한선 위 %p는 하한선 가까이 몰리고 꼬리가 길다. 서버와 같이 걸린 수가 2만을 넘을 때만 고르게 뽑는다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import {
  maxNationalAwardPoints,
  nationalAwardPointsV1Operations,
  nationalAwardPointsV1ResponseSchema,
  type AwardItemKey
} from '@eatbid/contracts/api/v1/analysis';

const ROUND_COUNT = 48_000;
const TOKENS = [...AUCTION_ITEM_ATOMS, 'unrestricted'] as const;
type Token = (typeof TOKENS)[number];
/**
 * 품목 칸 몫(천분율)이다. 운영 원문 라벨 실측(#496 댓글 12-16: 라벨 있음 75~78%)의 모양만 흉내 낸 합성 값이고, 한 공고에 칸 하나만 준다.
 */
const TOKEN_WEIGHTS: Readonly<Record<Token, number>> = {
  육류: 280,
  가금류: 45,
  농산물: 200,
  수산물: 75,
  가공식품: 115,
  김치류: 25,
  곡류: 20,
  우유류: 10,
  unrestricted: 230
};
/** 심화 분석 지역 fixture의 경남 전체·김해·양산·창원과 서울 강남, 그리고 그 밖의 전국이다. 몫은 천분율. */
const AREA_WEIGHTS: readonly (readonly [string, number])[] = [
  ['4900', 8],
  ['4901', 30],
  ['4903', 18],
  ['4904', 36],
  ['1001', 40],
  ['9999', 868]
];
const FROM_MS = Date.UTC(2025, 11, 14, 2);
const DAY_MS = 86_400_000;
/** 달마다 개찰 몫이다(12월부터). 학기 초(3월)·2학기 초(8~9월)에 몰리고 방학 달은 적다. */
const MONTH_WEIGHTS = [6, 5, 7, 14, 10, 9, 7, 5, 12, 10, 8, 7] as const;

interface Seed {
  readonly at: number;
  readonly pp: number;
  readonly token: Token;
  readonly area: string;
  readonly order: number;
}

/** 결정적 의사 난수다(mulberry32). 같은 fixture가 늘 같은 점을 낸다. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pick<Value>(weights: readonly (readonly [Value, number])[], roll: number): Value {
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let left = roll * total;
  for (const [value, weight] of weights) {
    left -= weight;
    if (left < 0) return value;
  }
  return weights[weights.length - 1]?.[0] as Value;
}

const MONTH_PICKS = MONTH_WEIGHTS.map((weight, index) => [index, weight] as const);
const TOKEN_PICKS = TOKENS.map((token) => [token, TOKEN_WEIGHTS[token]] as const);

const SEEDS: readonly Seed[] = (() => {
  const next = random(998);
  return Array.from({ length: ROUND_COUNT }, () => {
    const month = pick(MONTH_PICKS, next());
    const day = Math.floor(next() * 30);
    const token = pick(TOKEN_PICKS, next());
    // 하한선 가까이 몰리고 꼬리가 긴 모양(지수 분포, 평균 약 0.11%p). 육류는 조금 높고 품목 제한 없는 공고는 조금 낮다.
    const shift = token === '육류' ? 0.03 : token === 'unrestricted' ? -0.02 : 0;
    const pp = Math.min(0.95, Math.max(0, -Math.log(1 - next()) * 0.11 + shift));
    return {
      at: FROM_MS + (month * 30 + day) * DAY_MS,
      pp: Math.round(pp * 10_000) / 10_000,
      token,
      area: pick(AREA_WEIGHTS, next()),
      order: Math.floor(next() * 2 ** 31)
    };
  });
})();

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
  // 서버처럼 걸린 수가 상한을 넘을 때만 정해진 순서(서버의 해시 순 대신 미리 섞은 번호)로 고르게 뽑는다.
  const shown =
    picked.length > maxNationalAwardPoints
      ? picked.toSorted((a, b) => a.order - b.order).slice(0, maxNationalAwardPoints)
      : picked;
  const body = {
    points: shown.map((seed) => ({ openedAt: isoOf(seed.at), aboveFloorPp: ppText(seed.pp) })),
    facets: {
      items: TOKENS.map((token) => ({
        item: keyOf(token),
        count: base.filter((seed) => seed.token === token).length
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
      sampleCount: picked.length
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
