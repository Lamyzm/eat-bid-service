/**
 * @module 책임: 등록 사업자 목록 조회(listMyBusinesses)와, 사업장 표본 계정(owner-N)의 준비 상태(getMyReadiness)를 재현하는 브라우저 검증
 * 전용 fixture 응답기다. 설정 화면이 첫 페인트에 목록을 갖는지 보려면 이 응답이 필요하다. 제품 코드는 import하지 않는다.
 */
import {
  meV1Operations,
  myBusinessesV1ResponseSchema,
  myReadinessV1Operations,
  myReadinessV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import { WORK_BUSINESSES } from '../../src/app/(workspace)/work/__fixtures__/work-board';
import { REAL_BUSINESSES } from '../../src/app/(workspace)/work/__fixtures__/work-board-real';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

const operation = meV1Operations.listMyBusinesses;

// 합성 번호다. 실제 납품업체의 사업자등록번호를 쓰지 않는다. 연결·미관측 두 상태를 한 화면에서 본다.
const BUSINESSES = myBusinessesV1ResponseSchema.parse({
  businesses: [
    {
      businessId: '7',
      businessNumber: '9000000035',
      registeredAt: '2026-09-09T00:00:00Z',
      supplier: { kind: 'linked', supplierPartyId: '4101' },
      location: {
        addressText: '경상남도 창원시 의창구 중앙대로 151',
        updatedAt: '2026-09-09T00:00:00Z'
      }
    },
    {
      businessId: '8',
      businessNumber: '9000000049',
      registeredAt: '2026-09-09T00:10:00Z',
      supplier: { kind: 'unobserved' },
      location: null
    }
  ]
});

// 넣을 공고 시안 D의 다섯 업체다. 번호는 합성이고 이름은 eaT 명단에서 관측한 업체명 자리다.
const OWNER_LABELS = ['오뚜기축산', '신성유통', '한빛정육', '대성미트', '청솔식품'] as const;
const OWNER_NUMBERS = [
  '9000000108',
  '9000000113',
  '9000000127',
  '9000000132',
  '9000000146'
] as const;

function ownerBusinesses(count: number) {
  return myBusinessesV1ResponseSchema.parse({
    businesses: OWNER_LABELS.slice(0, count).map((label, index) => ({
      businessId: String(20 + index),
      businessNumber: OWNER_NUMBERS[index]!,
      registeredAt: `2026-09-0${index + 1}T00:00:00Z`,
      supplier: { kind: 'linked', supplierPartyId: String(4200 + index) },
      location: null,
      supplierLabel: label
    }))
  });
}

/** 요청 쿠키가 고른 계정의 등록 사업장이다. 결과 화면 fixture도 같은 계정의 사업장으로 장부를 깐다. */
export function businessesFor(request: Request) {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d+)`).exec(
    request.headers.get('cookie') ?? ''
  );
  if (owner === null) return BUSINESSES;
  // 10곳은 넣을 공고(W2)의 긴 이름 10곳 표본이다. 목록 표본의 사업장 칸과 같은 id라야 값 칸이 이름과 맞는다.
  if (owner[1] === '10')
    return myBusinessesV1ResponseSchema.parse({
      // 화면 대조 표본(#1106)을 고르면 그 계정의 사업장 12곳이다(work-board-fixture.ts `EATBID_FIXTURE_WORK_SAMPLE`).
      businesses: process.env.EATBID_FIXTURE_WORK_SAMPLE?.startsWith('real')
        ? REAL_BUSINESSES
        : WORK_BUSINESSES
    });
  return ownerBusinesses(Number(owner[1]));
}

export function myBusinessesResponse(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  if (pathname !== operation.openApiPath) return undefined;
  return Response.json(businessesFor(request));
}

/**
 * 사업장 표본 계정(owner-N)의 준비 상태다. 이용권이 살아 있는 고객이라 결과의 사업장 칩이 `값 받는 곳`을 센다. 다른 세션은 답하지 않아
 * 지금처럼 못 읽은 준비 상태(업무 문은 열고 칩은 세지 않음)로 둔다.
 */
export function myReadinessResponse(request: Request): Response | undefined {
  const { pathname } = new URL(request.url);
  if (pathname !== myReadinessV1Operations.getMyReadiness.openApiPath) return undefined;
  if (
    !new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}\\d+`).test(
      request.headers.get('cookie') ?? ''
    )
  )
    return undefined;
  return Response.json(
    myReadinessV1ResponseSchema.parse({
      businesses: businessesFor(request).businesses.map((business) => ({
        businessId: business.businessId,
        firstEatObservedAt: '2026-11-02T00:00:00Z'
      })),
      pass: { state: 'active', expiresOn: '2027-03-31', endingSoon: false }
    })
  );
}
