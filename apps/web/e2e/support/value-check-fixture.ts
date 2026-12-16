/**
 * @module 책임: 운영자 확인 대상 목록·넣기·빼기와 다시 계산한 성적 조회를 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다.
 *
 * 둘러보기 업체(7701)는 계산이 끝난 성적(표지 비슷해요)을, 다른 업체(7702)는 처음에 확인 대상이 아니다가 넣으면 대기로 바뀐다(#444).
 * `include=models`면 모델별 줄(#1041 시안의 지난 1년 표본: 5월은 넣은 공고 없음, 2월은 V6·B0 기억 모자람)과 이번 달 선정을 싣는다.
 * 넣은 상태는 `/__reset`이 지운다. 숫자는 합성 값이다.
 */
import {
  operatorValueCheckV1Operations,
  valueCheckCommandResultSchema,
  valueCheckScoreV1ResponseSchema,
  type ValueCheckModelMonth,
  type ValueCheckModelScore,
  type ValueCheckScoreMonth,
  type ValueCheckTarget
} from '@eatbid/contracts/api/v1/operator';

import { BROWSE_FIRM, OTHER_FIRM } from './operator-firms-fixture';

const operations = operatorValueCheckV1Operations;
const SCORE_PATTERN = new RegExp(
  `^${operations.getValueCheckScore.openApiPath.replace('{valueCheckTargetId}', '([^/]+)')}$`
);
const REMOVE_PATTERN = new RegExp(
  `^${operations.removeValueCheckTarget.openApiPath.replace('{valueCheckTargetId}', '([^/]+)')}$`
);

const DONE_TARGET: ValueCheckTarget = {
  valueCheckTargetId: '31',
  firm: BROWSE_FIRM,
  reason: '영업 자리 준비',
  addedAt: '2026-12-09T05:00:00Z',
  addedByPrincipalId: '1',
  status: { kind: 'done', startedAt: '2026-12-09T05:05:00Z', finishedAt: '2026-12-09T05:20:00Z' }
};

/** 넣은 업체(7702)의 확인 대상 줄이다. 넣기 전에는 없다. */
let added: ValueCheckTarget | null = null;

export function resetValueChecks(): void {
  added = null;
}

function replay(wins: number, amount: string, expected: string) {
  return {
    replayWins: wins,
    replayAmount: { amount, currency: 'KRW' as const },
    expectedWins: expected
  };
}

/** 2025-12부터 2026-11까지 열두 달이다. 넷째 달은 값을 내지 못한 달이다. */
function scoreMonths(): ValueCheckScoreMonth[] {
  return Array.from({ length: 12 }, (_, index) => {
    const year = index === 0 ? 2025 : 2026;
    const month = index === 0 ? 12 : index;
    const wins = index % 3 === 0 ? 1 : 0;
    return {
      month: `${year}-${String(month).padStart(2, '0')}`,
      auctionCount: 20,
      actual: replay(wins, wins === 0 ? '0.00' : '8111282.00', '0.800000'),
      eatbid:
        index === 3
          ? { state: 'none', reason: 'not-computed' }
          : {
              ...replay(
                index % 4 === 0 ? 1 : 0,
                index % 4 === 0 ? '7079060.00' : '0.00',
                '0.820000'
              ),
              state: 'value',
              kind: index < 6 ? 'formula' : 'learned',
              modelVersion: index < 6 ? 'b0-3m' : 'k2-207040fa1412'
            }
    };
  });
}

type Figure = readonly [number, number] | 'short';

/** 달, 넣은 공고, 실제·K2·V6·B0의 [낙찰 건수, 금액(만 원)]이다. 'short'는 직전 석 달 기억이 모자란 달이다. */
const MODEL_ROWS: readonly (readonly [string, number, Figure, Figure, Figure, Figure])[] = [
  ['2025-12', 22, [1, 812], [2, 1431], [1, 708], [1, 708]],
  ['2026-01', 18, [0, 0], [1, 655], [1, 655], [0, 0]],
  ['2026-02', 15, [1, 590], [1, 590], 'short', 'short'],
  ['2026-03', 24, [0, 0], [1, 912], [2, 1640], [1, 912]],
  ['2026-04', 21, [1, 733], [1, 733], [1, 733], [0, 0]],
  ['2026-05', 0, [0, 0], [0, 0], [0, 0], [0, 0]],
  ['2026-06', 23, [2, 1388], [2, 1388], [2, 1402], [1, 694]],
  ['2026-07', 17, [0, 0], [0, 0], [1, 547], [0, 0]],
  ['2026-08', 9, [0, 0], [0, 0], [0, 0], [0, 0]],
  ['2026-09', 26, [1, 861], [2, 1725], [2, 1725], [2, 1725]],
  ['2026-10', 31, [1, 902], [2, 1811], [1, 902], [1, 902]],
  ['2026-11', 30, [2, 1623], [3, 2437], [2, 1630], [1, 811]]
];

function figure(value: readonly [number, number]) {
  return replay(value[0], `${value[1] * 10_000}.00`, `${value[0]}.200000`);
}

function modelMonths(): ValueCheckModelMonth[] {
  return MODEL_ROWS.map(([month, auctionCount, actual, ...models]) => ({
    month,
    auctionCount,
    actual: figure(actual === 'short' ? [0, 0] : actual),
    models: (['k2', 'v6', 'b0'] as const).map((modelId, index) => {
      const value = models[index] ?? 'short';
      return value === 'short'
        ? { state: 'none' as const, modelId, reason: 'below-memory-minimum' as const }
        : { state: 'value' as const, modelId, modelVersion: `${modelId}-v`, ...figure(value) };
    })
  }));
}

function modelScore(): ValueCheckModelScore {
  return {
    selection: {
      month: '2026-12',
      modelId: 'k2',
      reason: 'leader',
      windowFrom: '2026-06',
      windowTo: '2026-11',
      windowAuctionCount: 136,
      windowWins: [
        { modelId: 'k2', replayWins: 9 },
        { modelId: 'v6', replayWins: 8 },
        { modelId: 'b0', replayWins: 5 }
      ],
      ruleVersion: 'sel-2026-12-16'
    },
    verdict: { mark: 'beats', months: 11, auctions: 236 },
    salesReadiness: { readiness: 'works', multiplier: '1.62' },
    months: modelMonths()
  };
}

function targets(): ValueCheckTarget[] {
  return added === null ? [DONE_TARGET] : [DONE_TARGET, added];
}

export function valueCheckResponse(request: Request): Response | Promise<Response> | undefined {
  const { pathname } = new URL(request.url);
  if (pathname === operations.listValueCheckTargets.openApiPath) {
    if (request.method === 'POST') return addResponse(request);
    if (request.method !== 'GET') return undefined;
    return Response.json(
      operations.listValueCheckTargets.successResponses[200].schema.parse({
        asOf: '2026-12-10T05:00:00Z',
        targets: targets()
      })
    );
  }
  const removal = REMOVE_PATTERN.exec(pathname);
  if (removal !== null && request.method === 'POST') {
    if (added?.valueCheckTargetId === removal[1]) added = null;
    return Response.json(
      valueCheckCommandResultSchema.parse({ kind: 'removed', removedAt: '2026-12-10T05:00:00Z' })
    );
  }
  const score = SCORE_PATTERN.exec(pathname);
  if (score === null || request.method !== 'GET') return undefined;
  const id = decodeURIComponent(score[1] ?? '');
  const withModels = new URL(request.url).searchParams.get('include') === 'models';
  return Response.json(
    valueCheckScoreV1ResponseSchema.parse({
      valueCheckTargetId: id,
      asOf: '2026-12-10T05:00:00Z',
      score:
        id === DONE_TARGET.valueCheckTargetId
          ? {
              kind: 'scored',
              buildId: '77',
              calculationVersion: 'value-check-replay-1',
              computedAt: '2026-12-09T05:20:00Z',
              verdict: { mark: 'similar', months: 11, auctions: 220 },
              salesReadiness: { readiness: 'not-working', multiplier: '1.03' },
              months: scoreMonths(),
              ...(withModels ? { models: modelScore() } : {})
            }
          : { kind: 'none' }
    })
  );
}

async function addResponse(request: Request): Promise<Response> {
  const body = operations.addValueCheckTarget.bodySchema.parse(await request.json());
  if (body.businessNumber === BROWSE_FIRM.businessNumber)
    return Response.json(
      valueCheckCommandResultSchema.parse({
        kind: 'rejected',
        rejection: {
          reason: 'already-checking',
          valueCheckTargetId: DONE_TARGET.valueCheckTargetId
        }
      })
    );
  if (body.businessNumber !== OTHER_FIRM.businessNumber)
    return Response.json(
      valueCheckCommandResultSchema.parse({
        kind: 'rejected',
        rejection: { reason: 'business-not-observed' }
      })
    );
  added = {
    valueCheckTargetId: '32',
    firm: OTHER_FIRM,
    reason: body.reason,
    addedAt: '2026-12-10T05:00:00Z',
    addedByPrincipalId: '1',
    status: { kind: 'pending' }
  };
  return Response.json(valueCheckCommandResultSchema.parse({ kind: 'added', target: added }));
}
