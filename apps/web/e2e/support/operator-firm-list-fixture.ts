/**
 * @module 책임: 업체 찾기 화면(#1676)이 읽는 전국 업체 목록과 고객이 있는 자리를 재현하는 브라우저 검증 전용 fixture 응답기다. 이 파일의 세션 쿠키에만 답한다.
 * 제품 코드는 import하지 않는다.
 *
 * 업체 이름, 수, 기준은 모두 지어낸 것이다. 저장소가 공개라 운영에서 쓰는 기준이나 센 수를 옮겨 적지 않는다.
 */
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import {
  operatorAccountSeatV1Operations,
  operatorFirmListV1Operations,
  operatorFirmPhoneV1Operations,
  type OperatorFirmListRule,
  type OperatorFirmListV1Response,
  type OperatorListedFirm
} from '@eatbid/contracts/api/v1/operator';

import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

export const FIRMS_SESSION_COOKIE_VALUE = `${OWNER_SESSION_COOKIE_PREFIX}2-firms`;
/** 같은 자료를 보는 다른 담당자다. 앞부분이 같아 이 파일의 응답도 함께 받는다. */
export const OTHER_CALLER_SESSION_COOKIE_VALUE = `${FIRMS_SESSION_COOKIE_VALUE}-other`;

const AS_OF = '2026-12-20T03:00:00Z';
const listOperation = operatorFirmListV1Operations.getOperatorFirmList;
const seatsOperation = operatorAccountSeatV1Operations.listOperatorSeats;
const holdersOperation = operatorFirmPhoneV1Operations.listOperatorFirmPhoneHolders;
const FIRMS = 620;

const AREAS = [
  '대전/전체',
  '강원/춘천시',
  '충북/청주시',
  '전북/전주시',
  '경북/안동시',
  '제주/제주시',
  '전남/목포시',
  '충북/청주시 흥덕구'
].map((label, index) => ({
  codeValueId: `9${10_000 + index}`,
  scheme: 'eat:eligibility-area',
  code: `${10_000 + index}`,
  label
}));

/** 이미 고객이 있는 지역과 품목이다. 업체를 담을 때 묻는 창이 이 자리에서 뜬다. */
export const CUSTOMER_AREA_CODE_VALUE_ID = AREAS[1]!.codeValueId;
export const CUSTOMER_ITEM = '육류';

export const FIRM_RULE: OperatorFirmListRule = {
  minimumBidCount: 300,
  minimumAverageAwardCount: '3.0',
  awardShareBelow: { value: '0.850000', unit: 'ratio' },
  activeWithinDays: 45,
  highBidFloorMultiplier: '1.2000',
  singleSeatShare: { value: '0.600000', unit: 'ratio' },
  excludedAreaCodeValueIds: [AREAS[6]!.codeValueId],
  recommendableShareBelow: { value: '0.350000', unit: 'ratio' },
  changedAt: '2026-12-18T01:00:00Z'
};

/** 상호가 길어 뒤쪽이 잘리기 쉬운 업체다. 앞은 처음 화면의 첫 줄에, 뒤는 뺀 까닭이 둘인 업체라 찾을 때만 나온다. */
const LONG_NAMED = new Set([588, 318]);

/** 같은 차례로 늘 같은 수를 준다. 시험을 다시 돌려도 목록이 바뀌지 않는다. */
function roll(seed: number, salt: number): number {
  const value = Math.sin(seed * 12.9898 + salt * 78.233) * 43_758.5453;
  return value - Math.floor(value);
}

function listedFirm(index: number): OperatorListedFirm {
  const at = (salt: number) => roll(index, salt);
  const bidCount = Math.max(1, Math.round(at(1) < 0.55 ? 330 + at(2) * 260 : at(2) * 420));
  const average = bidCount * (0.02 + at(3) * 0.02);
  const awardedCount = Math.round(average * (0.15 + at(4) * 1.9));
  const highBidCount = at(5) < 0.06 ? Math.round(bidCount * 0.5) : 0;
  const percent = Math.round((awardedCount / average) * 100);
  // 서버처럼 평균이 기준보다 작은 업체도 퍼센트는 준다. 높은 투찰 때문에 적어 보일 뿐인 업체만 비운다.
  const few = average >= Number(FIRM_RULE.minimumAverageAwardCount) && percent < 85;
  const onlyLooksFew = few && highBidCount > 0;
  const item = AUCTION_ITEM_ATOMS[Math.floor(at(6) ** 1.6 * AUCTION_ITEM_ATOMS.length)]!;
  const second = AUCTION_ITEM_ATOMS[Math.floor(at(7) * AUCTION_ITEM_ATOMS.length)]!;
  const area = AREAS[Math.floor(at(8) ** 1.4 * AREAS.length)]!;
  const inactive = at(9) < 0.08;
  const recommendable = Math.round(bidCount * at(14));
  const name = ['예시푸드', '예시축산', '보기유통'][index % 3]!;
  return {
    supplierPartyId: `${5_000 + index}`,
    supplierLabel:
      index === 11
        ? null
        : `${LONG_NAMED.has(index) ? '농업회사법인 주식회사 ' : ''}${name} ${index + 1}`,
    bidCount,
    awardedCount,
    averageAwardCount: average.toFixed(1),
    nextRankCount: Math.round(average * at(10)),
    belowFloorCount: Math.round(bidCount * at(11) * 0.6),
    awardedAmount:
      index === 23 ? null : { amount: `${awardedCount * 1_234_567}.00`, currency: 'KRW' as const },
    lastOpenedOn: inactive ? '2026-09-14' : `2026-11-${10 + (index % 20)}`,
    highBids: { bidCount: highBidCount, awardedCount: 0 },
    recommendableBids: { bidCount: recommendable, unknownFloorBidCount: 0 },
    mainAreaCodeValueId: index % 97 === 0 ? null : area.codeValueId,
    items:
      at(12) < 0.06
        ? { kind: 'unknown' }
        : at(12) < 0.14
          ? { kind: 'several' }
          : { kind: 'known', items: at(13) < 0.2 && second !== item ? [item, second] : [item] },
    standing: {
      bidsMany: !inactive && bidCount >= FIRM_RULE.minimumBidCount,
      awardedFew: !inactive && few && !onlyLooksFew,
      awardedPercentOfAverage: onlyLooksFew ? null : percent
    },
    setAside: [
      ...(index % 41 === 0 ? (['customer'] as const) : []),
      ...(index % 53 === 0 ? (['declined'] as const) : []),
      ...(inactive ? (['inactive'] as const) : []),
      ...(recommendable < bidCount * 0.35 ? (['few-recommendable'] as const) : []),
      ...(area === AREAS[6] ? (['excluded-area'] as const) : [])
    ]
  };
}

export function firmList(
  over: Partial<OperatorFirmListV1Response> = {}
): OperatorFirmListV1Response {
  return listOperation.successResponses[200].schema.parse({
    period: { fromKst: '2025-12-01', throughKst: '2026-11-30' },
    lineage: {
      buildId: '901',
      sourceReleaseId: '00000000-0000-4000-8000-000000000001',
      calcVersion: 'v1',
      computedAt: '2026-12-19T12:40:00Z',
      coverage: null,
      regionScheme: 'eat:eligibility-area'
    },
    rule: FIRM_RULE,
    countedHighBidFloorMultiplier: FIRM_RULE.highBidFloorMultiplier,
    areas: AREAS,
    firms: Array.from({ length: FIRMS }, (_, index) => listedFirm(index)).toSorted(
      (left, right) => right.bidCount - left.bidCount
    ),
    asOf: AS_OF,
    ...over
  });
}

export function operatorFirmListResponse(request: Request): Response | undefined {
  const cookie = request.headers.get('cookie') ?? '';
  if (!cookie.includes(`${SESSION_COOKIE_NAME}=${FIRMS_SESSION_COOKIE_VALUE}`)) return undefined;
  const { pathname } = new URL(request.url);
  if (pathname === listOperation.openApiPath) return Response.json(firmList());
  // 세 곳에 한 곳은 전화번호가 적혀 있다.
  if (pathname === holdersOperation.openApiPath)
    return Response.json(
      holdersOperation.successResponses[200].schema.parse({
        supplierPartyIds: Array.from({ length: FIRMS }, (_, index) => index)
          .filter((index) => index % 3 === 0)
          .map((index) => `${5_000 + index}`)
      })
    );
  if (pathname !== seatsOperation.openApiPath) return undefined;
  return Response.json(
    seatsOperation.successResponses[200].schema.parse({
      areaGroups: [],
      occupied: [
        {
          areaCodeValueId: CUSTOMER_AREA_CODE_VALUE_ID,
          item: CUSTOMER_ITEM,
          accounts: [
            {
              accountSeatId: '821',
              workspaceId: '21',
              name: { kind: 'operator', text: '김가람' },
              active: true,
              addedAt: '2026-12-18T03:00:00Z'
            }
          ]
        }
      ],
      auctionCounts: null,
      asOf: AS_OF
    })
  );
}
