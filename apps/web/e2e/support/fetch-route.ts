/**
 * @module 책임: 화면 시험이 가로챈 요청을 서버에 넘겨 물을 때, 연결이 끊긴 것만 다시 묻는 한 가지 길을 소유한다.
 */
import type { APIResponse, Route } from '@playwright/test';

/** 첫 물음 뒤에 더 물어볼 횟수다. */
const RESET_RETRIES = 2;

/**
 * `route.fetch()`를 직접 부르지 말고 이것을 쓴다. Playwright는 연결을 다시 쓰므로, 시험 서버가 쉬는 연결을 닫는
 * 순간에 나간 요청은 화면과 상관없이 `socket hang up`(`ECONNRESET`)으로 끝난다.
 *
 * `maxRetries`는 `ECONNRESET`만 다시 묻는다. 4xx·5xx처럼 답이 온 실패는 그 답을 그대로 돌려주므로, 일부러
 * 실패를 보는 시험의 뜻은 바뀌지 않는다. 쓰기 요청도 다시 나갈 수 있어, 받은 횟수를 세는 서버에는 맞지 않는다.
 */
export function fetchRoute(
  route: Route,
  options?: Parameters<Route['fetch']>[0]
): Promise<APIResponse> {
  return route.fetch({ ...options, maxRetries: RESET_RETRIES });
}
