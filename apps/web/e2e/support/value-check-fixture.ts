/**
 * @module 책임: 운영자 확인 대상 목록·넣기·빼기와 다시 계산한 성적 조회를 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다.
 *
 * 둘러보기 업체(7701)는 계산이 끝난 성적(표지 비슷해요)을, 다른 업체(7702)는 처음에 확인 대상이 아니다가 넣으면 대기로 바뀐다(#444).
 * 넣은 상태는 `/__reset`이 지운다. 숫자는 합성 값이다.
 */
import {
  operatorValueCheckV1Operations,
  valueCheckCommandResultSchema,
  valueCheckScoreV1ResponseSchema,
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
              months: scoreMonths()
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
