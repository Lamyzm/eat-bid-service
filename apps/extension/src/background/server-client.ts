/**
 * @module 책임: 우리 Server의 공개 operation 여덟(확장 버전 판정, 세션, 등록 사업장 목록, 사업장 공고 값, 이용권 기간, 패널 공고 기록, 오늘 넣을 공고, 사업장 eaT 관측 남기기)을 사이트 로그인
 * 쿠키로 부르고, 상태 번호와 본문을 그대로 돌려주는 background 칸의 전송을 소유한다. 본문 해석은 judge가 한다. 그 쿠키의 로그인을 연장하는 일도 맡는다.
 *
 * 로그인은 사이트 세션을 그대로 쓴다(ADR 0032 §1, #270). 확장은 manifest의 host 권한으로 사이트 origin에 요청하고, 브라우저가 그
 * origin의 세션 쿠키(`HttpOnly`, `SameSite=Lax`)를 싣는다. 확장은 토큰을 저장하지 않는다 — 쿠키는 확장 코드가 읽을 수
 * 없고, 사이트에서 로그아웃하면 확장도 같이 로그아웃된다. 경로는 계약 operation에서만 만든다(AGENTS 19).
 */
import { extensionV1Operations } from '@eatbid/contracts/api/v1/extension';
import {
  meV1Operations,
  myBusinessBidValueV1Operations,
  myBusinessEatObservationV1Operations,
  myPanelNoticeV1Operations,
  myPanelTodayV1Operations,
  myReadinessV1Operations,
  type MyPanelNoticeInclude,
  type RecordBusinessEatObservationCommand,
} from '@eatbid/contracts/api/v1/me';
import { sessionV1Operations } from '@eatbid/contracts/api/v1/session';

/** 상태 번호와 JSON 본문이다. 네트워크 자체가 실패했으면 상태가 0이다. */
export interface ServerResult {
  readonly status: number;
  readonly body: unknown;
}

export interface ServerClient {
  /** 이 확장 버전을 서버가 아직 받는지 묻는다(#488). 버전은 만들 때 받은 manifest 버전이다. */
  compatibility(): Promise<ServerResult>;
  session(): Promise<ServerResult>;
  businesses(): Promise<ServerResult>;
  bidValue(businessId: string, bidNo: string): Promise<ServerResult>;
  readiness(): Promise<ServerResult>;
  /** `recentYear`면 그 사업장의 최근 1년도 함께 묻는다. */
  panelNotice(businessId: string, bidNo: string, recentYear: boolean): Promise<ServerResult>;
  panelToday(): Promise<ServerResult>;
  recordEatObservation(businessId: string, observation: RecordBusinessEatObservationCommand): Promise<ServerResult>;
  /** 사이트 로그인이 연장할 때가 됐으면 늘린다(#1663). 됐는지 안 됐는지 말하지 않는다 — 실패해도 지금 로그인은 그대로이고 다음에 다시 한다. */
  renewSignIn(): Promise<null>;
}

/**
 * 인증 provider가 세션 확인(GET)과 갱신(POST)을 함께 받는 경로다. provider 전송에는 계약 operation이 없어 여기에 적는다(ADR 0032 §5). 사이트 화면은
 * provider의 웹 클라이언트로 같은 경로를 부른다.
 */
const SESSION_PATH = '/api/auth/get-session';

/** 답에는 세션 토큰도 들어 있다. 갱신을 권하는지만 보고 버린다. 패널에 넘기거나 적지 않는다. */
function recommendsRenewal({ status, body }: ServerResult): boolean {
  return status === 200 && typeof body === 'object' && body !== null && (body as { needsRefresh?: unknown }).needsRefresh === true;
}

const REQUEST_TIMEOUT_MS = 10_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export function createServerClient(siteOrigin: string, fetchImpl: Fetch, extensionVersion: string): ServerClient {
  async function send(path: string, body?: RecordBusinessEatObservationCommand | Record<string, never>): Promise<ServerResult> {
    try {
      // 개인 응답이라 브라우저 캐시를 거치지 않는다. 서버도 `private, no-store`를 붙인다(ADR 0032 §1).
      const response = await fetchImpl(new URL(path, siteOrigin).toString(), {
        // 쓰기는 POST다. 브라우저가 `Origin: chrome-extension://<고정 id>`를 붙이고, Server는 그 origin이 허용 목록에 있을 때만
        // 받는다(ADR 0032 §9). id는 manifest 공개 키로 고정돼 있다(scripts/extension-identity.mjs).
        method: body === undefined ? 'GET' : 'POST',
        credentials: 'include',
        cache: 'no-store',
        // 끝없이 기다리면 패널이 "불러오는 중"에 멈춘다. 시간이 넘으면 실패로 보고 다시 불러오기 단추를 보인다.
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: body === undefined
          ? { accept: 'application/json, application/problem+json' }
          : { accept: 'application/json, application/problem+json', 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      // 오류 응답도 본문을 끝까지 읽는다. 읽지 않고 버리면 Node·크롬 모두 연결을 붙든다.
      const answer: unknown = await response.json().catch(() => null);
      return { status: response.status, body: answer };
    } catch {
      return { status: 0, body: null };
    }
  }
  return {
    compatibility: () =>
      send(extensionV1Operations.getExtensionCompatibility.buildPath({ path: undefined, query: { version: extensionVersion } })),
    session: () => send(sessionV1Operations.getCurrentSession.buildPath({ path: undefined })),
    // 패널 머리에 업체 이름을 보이려고 원본 업체명을 함께 받는다. eaT 화면에서 이름을 못 읽은 때만 쓴다.
    businesses: () => send(meV1Operations.listMyBusinesses.buildPath({ path: undefined, query: { include: 'supplier-label' } })),
    // 값 칸을 넣을 공고와 같은 판정(`valued`)으로(#533), 공고 머리에 공고명을 더해(#982) 받는다. 옛 server는 모르는 include에 400을 내므로, 400이면
    // 공고명을 빼고 다시 묻는다 — 공고명 하나 때문에 값까지 못 보이지 않게 한다.
    bidValue: async (businessId, bidNo) => {
      const operation = myBusinessBidValueV1Operations.getMyBusinessBidValue;
      const ask = (include: readonly ('business-value' | 'auction-context')[]) =>
        send(operation.buildPath({ path: { businessId }, query: { bidNo, include: [...include] } }));
      const context = await ask(['business-value', 'auction-context']);
      return context.status === 400 ? ask(['business-value']) : context;
    },
    // 이용권 없음과 만료를 가르고 만료 7일 안 칩을 붙일 기간이다(#383). 옛 server의 404는 패널이 모름으로 읽는다.
    readiness: () => send(myReadinessV1Operations.getMyReadiness.buildPath({ path: undefined })),
    // 지난 낙찰, 넣은 사업장, 개찰 결과다(#1389, #1556). 옛 server의 404는 패널이 모름으로 읽고 그 칸만 비운다. 덧붙인 칸을 모르는 server는 400을 내므로
    // 덧붙이지 않고 다시 묻는다 — 지난 낙찰까지 잃지 않는다.
    panelNotice: async (businessId, bidNo, recentYear) => {
      const { getMyPanelNotice } = myPanelNoticeV1Operations;
      const include: MyPanelNoticeInclude[] = ['without-pass', 'my-businesses', 'item-label', ...(recentYear ? ['recent-year' as const, 'recent-year-compared-won' as const] : [])];
      const full = await send(getMyPanelNotice.buildPath({ path: { businessId }, query: { bidNo, include } }));
      return full.status === 400 ? send(getMyPanelNotice.buildPath({ path: { businessId }, query: { bidNo } })) : full;
    },
    panelToday: () => send(myPanelTodayV1Operations.listMyPanelTodayNotices.buildPath({ path: undefined })),
    recordEatObservation: (businessId, observation) => send(
      myBusinessEatObservationV1Operations.recordMyBusinessEatObservation.buildPath({ path: { businessId }, query: undefined }),
      observation,
    ),
    // 만료를 늘리고 쿠키를 새로 심는 일은 POST만 한다. 마지막으로 늘린 지 하루가 안 됐거나 읽기 전용인 세션에는 Server가 갱신을 권하지 않아 POST를 보내지 않는다.
    renewSignIn: async () => {
      if (recommendsRenewal(await send(SESSION_PATH))) await send(SESSION_PATH, {});
      return null;
    },
  };
}
