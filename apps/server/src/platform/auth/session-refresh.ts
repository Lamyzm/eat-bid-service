/**
 * @module 책임: 세션을 연장하는 요청이 쿠키 사본이 아니라 저장소의 세션을 보고 판정하게 한다(ADR 0032 §1·§12).
 */
import { createAuthMiddleware } from "better-auth/api";

/**
 * 화면은 세션 확인 GET의 답이 갱신을 권하면 같은 쿠키로 곧바로 POST를 보낸다. 그 GET의 답이 사본 쿠키도 새로 심으므로, 그대로 두면 provider가 POST에서도
 * 사본을 먼저 읽고 연장하지 않은 채 끝내 로그인이 만료 시각에 풀린다(#1660). GET은 바꾸지 않는다. 사본이 요청마다의 저장소 조회를 없앤다.
 */
export function sessionRefreshPlugin() {
  return {
    id: "eatbid-session-refresh",
    hooks: {
      before: [{
        matcher: (context: { readonly path?: string; readonly method?: string }) => context.path === "/get-session" && context.method === "POST",
        // provider는 여기서 돌려준 값을 요청에 합쳐 endpoint를 부른다. 겹치는 값은 이쪽이 이기므로 요청이 사본을 쓰라고 정할 수 없다.
        handler: createAuthMiddleware(async () => ({ context: { query: { disableCookieCache: true } } })),
      }],
    },
  };
}
