/**
 * @module 책임: 내 계정(`/account`, #1250)이 읽고 쓰는 조회와 명령을 재현하는 브라우저 검증 전용 fixture 응답기다. 쿠키
 * `fixture-account-<사업장 수>[-<장면>]` 계정의 사업장·이용권·확장 연결·지난 1년 성적에 답하고, 등록·빼기·번호 저장을 계정마다 기억한다. 제품 코드는
 * import하지 않는다.
 */
import {
  meV1Operations,
  myContactV1Operations,
  myReadinessV1Operations,
  myReadinessV1ResponseSchema,
  myResultPeriodsV1Operations,
  type MyReadinessPass,
  type RegisteredBusiness
} from '@eatbid/contracts/api/v1/me';

import { fixtureAccountOf, type AccountScene, type FixtureAccount } from './account/account';
import { homeBusinesses } from './home/account';
import { homeAccountInput } from './my-home-fixture';
import { instantSecondsIso } from './open-auction-rows';
import { periodsResponse } from './result-board/responses';
import { SESSION_COOKIE_NAME } from './session-fixture';

const DAY = 24 * 60 * 60 * 1_000;
const KST = 9 * 60 * 60 * 1_000;
const SLOW_MILLISECONDS = 1_800;
const CONNECTED_AT = '2026-12-15T01:00:00Z';
export const FIXTURE_PHONE = '010-0000-1234';

interface AccountState {
  readonly businesses: readonly RegisteredBusiness[];
  readonly phoneNumber: string | null;
}
const states = new Map<string, AccountState>();

export function resetAccounts(): void {
  states.clear();
}

const stateOf = ({ key, count }: FixtureAccount): AccountState =>
  states.get(key) ?? { businesses: homeBusinesses(count).businesses, phoneNumber: null };

/** 오늘(KST)에서 `days`일 뒤의 날짜다. */
const dayAhead = (days: number) => instantSecondsIso(Date.now() + KST + days * DAY).slice(0, 10);

function passOf(scene: AccountScene): MyReadinessPass {
  switch (scene) {
    case 'new':
    case 'nopass':
    case 'unreachable':
      return { state: 'none' };
    case 'ended':
      return { state: 'ended', expiresOn: dayAhead(-3) };
    case 'ending':
      return { state: 'active', expiresOn: dayAhead(5), endingSoon: true };
    default:
      return { state: 'active', expiresOn: dayAhead(97), endingSoon: false };
  }
}

function isConnected(scene: AccountScene, index: number): boolean {
  if (scene === 'new' || scene === 'off') return false;
  return scene !== 'part' || index === 0;
}

function problem(status: 403 | 404 | 409 | 503, code: string): Response {
  return Response.json(
    {
      type: `https://eatbid.dev/problems/${code.toLowerCase().replaceAll('_', '-')}`,
      title: '처리할 수 없음',
      status,
      code,
      requestId: `fixture-account-${status}`
    },
    { status }
  );
}

/** 방금 등록해 eaT 명단에서 아직 찾지 못한 사업장은 연결 안 됨과 0건으로 답한다. */
function periodsOf(account: FixtureAccount, params: URLSearchParams): Response {
  const span = { fromMonth: params.get('fromMonth')!, throughMonth: params.get('throughMonth')! };
  const { businesses } = stateOf(account);
  const known = businesses.filter(({ supplier }) => supplier.kind === 'linked');
  const input = homeAccountInput(
    { key: account.key, count: account.count, scene: 'usual' },
    known.map(({ businessId }) => businessId)
  );
  if (input === 'forbidden') return problem(403, 'FORBIDDEN');
  const none = known.length === 0;
  const counted = periodsResponse({
    ...input,
    ...span,
    ...(none ? { auctions: [], businesses: [] } : {}),
    include: []
  });
  const waiting = periodsResponse({
    ...input,
    ...span,
    auctions: [],
    businesses: businesses
      .filter(({ supplier }) => supplier.kind !== 'linked')
      .map(({ businessId }) => ({ businessId, supplierPartyId: '0' })),
    linked: false,
    include: []
  });
  return Response.json({
    ...counted,
    businesses: [...counted.businesses, ...waiting.businesses]
  });
}

async function changed(
  request: Request,
  account: FixtureAccount,
  pathname: string
): Promise<Response | undefined> {
  const state = stateOf(account);
  const { registerMyBusiness, revokeMyBusiness } = meV1Operations;
  const { putMyContactPhone } = myContactV1Operations;
  if (request.method === 'POST' && pathname === registerMyBusiness.openApiPath) {
    const { businessNumber } = registerMyBusiness.bodySchema.parse(await request.json());
    if (state.businesses.some((business) => business.businessNumber === businessNumber))
      return problem(409, 'CONFLICT');
    const business: RegisteredBusiness = {
      businessId: String(900 + states.size * 100 + state.businesses.length),
      businessNumber,
      registeredAt: instantSecondsIso(Date.now()),
      supplier: { kind: 'unobserved' },
      location: null
    };
    states.set(account.key, { ...state, businesses: [...state.businesses, business] });
    return Response.json(registerMyBusiness.successResponses[201].schema.parse({ business }), {
      status: 201
    });
  }
  if (request.method === 'DELETE') {
    const left = state.businesses.filter(
      ({ businessId }) => revokeMyBusiness.buildPath({ path: { businessId } }) !== pathname
    );
    const gone = state.businesses.find((business) => !left.includes(business));
    if (gone === undefined) return problem(404, 'NOT_FOUND');
    states.set(account.key, { ...state, businesses: left });
    return Response.json(
      revokeMyBusiness.successResponses[200].schema.parse({
        businessId: gone.businessId,
        revokedAt: instantSecondsIso(Date.now())
      })
    );
  }
  if (request.method === 'PUT' && pathname === putMyContactPhone.openApiPath) {
    const { phoneNumber } = putMyContactPhone.bodySchema.parse(await request.json());
    states.set(account.key, { ...state, phoneNumber });
    return Response.json({ phoneNumber });
  }
  return undefined;
}

function contactOf(scene: AccountScene | undefined) {
  return {
    contact: {
      phoneNumber: scene === 'bare' || scene === 'unreachable' ? null : FIXTURE_PHONE,
      bankAccount:
        scene === 'bank' || scene === 'unreachable'
          ? { bankName: '가온은행', accountNumber: '000-00-000000', accountHolder: '가나다라' }
          : null
    }
  };
}

function read(account: FixtureAccount, pathname: string, params: URLSearchParams) {
  const { businesses, phoneNumber } = stateOf(account);
  if (pathname === meV1Operations.listMyBusinesses.openApiPath)
    return Response.json({ businesses });
  if (pathname === myReadinessV1Operations.getMyReadiness.openApiPath)
    return Response.json(
      myReadinessV1ResponseSchema.parse({
        businesses: businesses.map(({ businessId, supplier }, index) => ({
          businessId,
          firstEatObservedAt:
            supplier.kind === 'linked' && isConnected(account.scene, index) ? CONNECTED_AT : null
        })),
        pass: passOf(account.scene)
      })
    );
  if (pathname === myContactV1Operations.getMyContactPhone.openApiPath)
    return Response.json({ phoneNumber });
  if (pathname === myContactV1Operations.getMyOperatorContact.openApiPath)
    return Response.json(contactOf(account.scene));
  if (pathname === myResultPeriodsV1Operations.getMyResultPeriods.openApiPath)
    return periodsOf(account, params);
  return undefined;
}

export async function myAccountResponse(request: Request): Promise<Response | undefined> {
  const { pathname, searchParams } = new URL(request.url);
  const account = fixtureAccountOf(request);
  if (account === undefined) {
    // 다른 화면의 시험 계정도 내 계정을 연다. 문의 연락처와 번호만 여기서 답한다.
    const signedIn = (request.headers.get('cookie') ?? '').includes(`${SESSION_COOKIE_NAME}=`);
    if (!signedIn || request.method !== 'GET') return undefined;
    if (pathname === myContactV1Operations.getMyContactPhone.openApiPath)
      return Response.json({ phoneNumber: null });
    if (pathname === myContactV1Operations.getMyOperatorContact.openApiPath)
      return Response.json(contactOf(undefined));
    return undefined;
  }
  if (request.method !== 'GET') return changed(request, account, pathname);
  const found = read(account, pathname, searchParams);
  if (found === undefined) return undefined;
  if (account.scene === 'down') return problem(503, 'DEPENDENCY_UNAVAILABLE');
  if (account.scene === 'slow') await Bun.sleep(SLOW_MILLISECONDS);
  return found;
}
