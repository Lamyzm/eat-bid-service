/**
 * @module 책임: browser same-origin fetch를 계약 검증 request adapter로 한 번 조립하고, 401을 받으면 화면 전체 `page.sign-in` 신호를 켠다.
 */
import { requireSignIn } from '@/shared/ui/state-page-signal';

import {
  createContractRequest,
  type ContractRequest,
  type FetchImplementation
} from './request-contract';
import { transportResilience } from './request-resilience';

export function createBrowserRequest(fetchImplementation: FetchImplementation): ContractRequest {
  return createContractRequest({
    fetch: fetchImplementation,
    resilience: transportResilience.browserRead,
    // 세션이 끝난 뒤의 브라우저 요청은 어느 칸에서 났든 화면 전체 상태로 말한다. 칸마다 `불러오지 못했어요`를 띄우면 할 일(다시
    // 로그인)이 보이지 않는다.
    onSignInRequired: requireSignIn
  });
}

// Browser는 same-origin 상대 경로만 사용하고 development proxy 또는 production ingress에 routing을 맡긴다.
// fetch를 감싸지 않고 호출 시점에 전역에서 읽어 계측 도구가 교체한 구현을 그대로 통과시킨다.
export const browserRequest = createBrowserRequest((input, init) => fetch(input, init));
