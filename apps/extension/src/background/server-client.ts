/**
 * @module 책임: 우리 Server의 공개 operation 넷(세션, 등록 사업장 목록, 사업장 공고 값, 사업장 eaT 관측 남기기)을 사이트 로그인
 * 쿠키로 부르고, 상태 번호와 본문을 그대로 돌려주는 background 칸의 전송을 소유한다. 본문 해석은 judge가 한다.
 *
 * 로그인은 사이트 세션을 그대로 쓴다(ADR 0032 §1, #270). 확장은 manifest의 host 권한으로 사이트 origin에 요청하고, 브라우저가 그
 * origin의 세션 쿠키(`HttpOnly`, `SameSite=Lax`)를 싣는다. 확장은 토큰을 따로 받거나 저장하지 않는다 — 쿠키는 확장 코드가 읽을 수
 * 없고, 사이트에서 로그아웃하면 확장도 같이 로그아웃된다. 경로는 계약 operation에서만 만든다(AGENTS 19).
 */
import {
  meV1Operations,
  myBusinessBidValueV1Operations,
  myBusinessEatObservationV1Operations,
  type RecordBusinessEatObservationCommand,
} from '@eatbid/contracts/api/v1/me';
import { sessionV1Operations } from '@eatbid/contracts/api/v1/session';

/** 상태 번호와 JSON 본문이다. 네트워크 자체가 실패했으면 상태가 0이다. */
export interface ServerResult {
  readonly status: number;
  readonly body: unknown;
}

export interface ServerClient {
  session(): Promise<ServerResult>;
  businesses(): Promise<ServerResult>;
  bidValue(businessId: string, bidNo: string): Promise<ServerResult>;
  recordEatObservation(businessId: string, observation: RecordBusinessEatObservationCommand): Promise<ServerResult>;
}

const REQUEST_TIMEOUT_MS = 10_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export function createServerClient(siteOrigin: string, fetchImpl: Fetch): ServerClient {
  async function send(path: string, body?: RecordBusinessEatObservationCommand): Promise<ServerResult> {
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
    session: () => send(sessionV1Operations.getCurrentSession.buildPath({ path: undefined })),
    // 패널 머리에 업체 이름을 보이려고 원본 업체명을 함께 받는다. eaT 화면에서 이름을 못 읽은 때만 쓴다.
    businesses: () => send(meV1Operations.listMyBusinesses.buildPath({ path: undefined, query: { include: 'supplier-label' } })),
    bidValue: (businessId, bidNo) =>
      send(myBusinessBidValueV1Operations.getMyBusinessBidValue.buildPath({ path: { businessId }, query: { bidNo } })),
    recordEatObservation: (businessId, observation) => send(
      myBusinessEatObservationV1Operations.recordMyBusinessEatObservation.buildPath({ path: { businessId }, query: undefined }),
      observation,
    ),
  };
}
