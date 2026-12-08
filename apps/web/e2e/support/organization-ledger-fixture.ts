/**
 * @module 책임: 기관별 공고 장부 조회(getOrganizationAuctionLedger) 하나만 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는
 * import하지 않는다.
 *
 * 학교 시안 상태 1(공고 12건, 합 444곳, 첫 사업장 하한미달 3건, 둘째 사업장 넣은 공고 9건 중 하한미달 5건)을 그대로 깐다. 둘째
 * 사업장은 등록 순서 둘째(합성 id 21)다. 숫자와 낙찰 업체 이름은 합성 값이다.
 */
import {
  auctionLedgerV1Operations,
  auctionLedgerV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '../../src/entities/auction-ledger/__fixtures__/ledger';

const operation = auctionLedgerV1Operations.getOrganizationAuctionLedger;
const PATH_PATTERN = new RegExp(
  `^${operation.openApiPath.replace('{organizationId}', '([^/]+)')}$`
);

/** 화면 검사가 여는 학교다. 공고 상세 fixture의 칠산초(41)와 겹치지 않게 따로 둔다. */
export const FIXTURE_SCHOOL_ID = '42';
/** 장부가 없다고 답하는(404 Problem) 기관이다. */
export const MISSING_SCHOOL_ID = '999';
const SCHOOL = '진영대창초등학교';

// [개찰일, 하한선, 낙찰, 참여 수, 낙찰 업체, 첫 사업장 값, 둘째 사업장 값(null은 안 넣음)]
const NOTICES = [
  ['2026-03-20', '89.1500', '89.1900', 36, '가야축산', '89.3200', '89.2000'],
  ['2026-04-17', '89.4000', '89.4210', 38, '장유푸드', '89.5000', null],
  ['2026-05-15', '89.6200', '89.6500', 35, '가야축산', '89.5800', '89.7900'],
  ['2026-06-12', '89.0500', '89.0780', 39, null, '89.2600', '89.1200'],
  ['2026-07-10', '89.7700', '89.8010', 37, '진례미트', '89.6900', null],
  ['2026-08-28', '89.2100', '89.2330', 36, '장유푸드', '89.4000', '89.1500'],
  ['2026-09-17', '89.3000', '89.3300', 38, '가야축산', '89.7700', '89.2400'],
  ['2026-10-08', '89.0500', '89.0900', 37, '진례미트', '88.9800', null],
  ['2026-10-22', '89.9000', '89.9250', 36, '장유푸드', '90.0200', '89.6600'],
  ['2026-11-13', '89.5400', '89.5660', 38, '가야축산', '89.7000', '89.6000'],
  ['2026-11-27', '89.1200', '89.1500', 37, '진례미트', '89.3000', '89.0100'],
  ['2026-12-04', '89.2680', '89.2900', 37, '장유푸드', '89.4120', '89.1050']
] as const;

function own(value: string | null, floor: string) {
  if (value === null) return null;
  return { value: ledgerValue(value), belowFloor: Number(value) < Number(floor), won: false };
}

function rows() {
  return NOTICES.flatMap(([day, floor, winning, bidders, winner, first, second], index) =>
    (
      [
        ['20', first],
        ['21', second]
      ] as const
    ).map(([businessId, value]) => ({
      ...ledgerRow({
        auctionId: String(9101 + index),
        businessId,
        openedAt: `${day}T02:00:00Z`,
        openedMonth: day.slice(0, 7),
        label: SCHOOL,
        title: `${Number(day.slice(5, 7))}월 축산물 구매`,
        floor,
        outcome: { state: 'awarded', winning: ledgerValue(winning) },
        own: own(value, floor),
        eatbid:
          index % 4 === 3
            ? { state: 'none', reason: 'outside-pass' }
            : {
                state: 'value',
                // 짝수 번째는 하한선 바로 그 값(낙찰 자리), 홀수 번째는 낙찰 값과 같아 지는 자리다.
                value: ledgerValue(index % 2 === 0 ? floor : winning),
                modelVersion: '207040fa1412'
              }
      }),
      bidderCount: bidders,
      winner: { name: winner }
    }))
  );
}

export function organizationLedgerResponse(request: Request): Response | undefined {
  const match = PATH_PATTERN.exec(new URL(request.url).pathname);
  if (match === null) return undefined;
  const organizationId = decodeURIComponent(match[1] ?? '');
  // 다른 기관(공고 상세 fixture의 41 등)은 그 응답기에 넘긴다.
  if (organizationId !== FIXTURE_SCHOOL_ID && organizationId !== MISSING_SCHOOL_ID) {
    return undefined;
  }
  if (organizationId === MISSING_SCHOOL_ID) {
    const problem = operation.problemResponses[404].schema.parse({
      type: 'about:blank',
      title: '기관을 찾을 수 없음',
      status: 404,
      code: 'NOT_FOUND',
      requestId: 'fixture-request-organization-404'
    });
    return Response.json(problem, { status: 404 });
  }
  const body = {
    ...ledgerResponse(rows(), '20'),
    businesses: [
      { businessId: '20', linked: true },
      { businessId: '21', linked: true }
    ]
  };
  return Response.json(auctionLedgerV1ResponseSchema.parse(body));
}
