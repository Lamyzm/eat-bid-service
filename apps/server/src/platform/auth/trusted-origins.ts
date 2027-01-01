/**
 * @module 책임: 인증 provider가 요청마다 받아 줄 origin을 정한다. 웹 화면의 origin은 어느 요청에서나, 크롬 확장의 origin은 세션 갱신에서만 받는다(ADR 0032 §9).
 */
import { webOrigins } from "../config/environment";

/**
 * 로그인·로그아웃은 사이트 화면에서만 하므로 확장의 origin을 provider 전체에 열지 않는다. 확장만 쓰는 사람의 세션도 이어지도록 만료를 늘리는 요청
 * 하나만 받는다(#1663). `allowed`는 서버가 검증한 `CORS_ORIGINS` 그대로다 — 목록에 없는 확장은 여기서도 거절된다.
 *
 * provider는 이 함수를 요청마다 부르고, 서버가 켜질 때와 서버 코드가 `auth.api`로 부를 때는 요청 없이 부른다. 그때는 웹 origin만이다.
 */
export function trustedOriginsByRequest(allowed: readonly string[], renewalPath: string) {
  const web = webOrigins(allowed);
  return (request?: Request): string[] => {
    const renewal = request?.method === "POST" && new URL(request.url).pathname === renewalPath;
    return [...(renewal ? allowed : web)];
  };
}
