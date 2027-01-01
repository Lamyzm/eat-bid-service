/**
 * @module 책임: 확장 e2e의 가짜 Server에서 사이트 로그인·로그아웃(쿠키 심기와 지우기)과, 인증 provider의 세션 확인·갱신(`/api/auth/get-session`) 답을 흉내 낸다.
 *
 * 갱신은 `/login?renewal=due`로 로그인했을 때만 권한다. 진짜 provider에서 마지막으로 늘린 지 하루가 지난 세션이다. 이 요청은 패널이 값을 묻는 순서와
 * 상관없이 나가므로 `/__requests`에 섞지 않고 `/__sign-in`에 따로 적는다.
 */
import { EXTENSION_ORIGIN } from "../scripts/extension-identity.mjs";

const COOKIE = "fake-eatbid-session";
const SESSION_PATH = "/api/auth/get-session";
const DAY_SECONDS = 24 * 60 * 60;
/** 갱신할 때가 된 세션에 남은 시간과, 갱신한 세션의 수명이다. 진짜와 같은 7일짜리다. */
const DUE_SECONDS = 5 * DAY_SECONDS;
const RENEWED_SECONDS = 7 * DAY_SECONDS;

/** 세션 확인이 갱신을 권한 뒤 그 갱신이 어떻게 끝날지다. `refused`는 갱신을 403으로 거절하고, `down`은 인증 경로만 답하지 않는다. */
const RENEWALS = new Set(["due", "refused", "down"]);
let renewal = null;
/** 받은 세션 확인과 갱신이다. 쿠키 값은 적지 않는다. */
const received = [];

export const isSignedIn = (request) => (request.headers.cookie ?? "").split(/;\s*/u).includes(`${COOKIE}=1`);

export function resetSignIn() {
  renewal = null;
  received.length = 0;
}

const sessionCookie = (maxAge) => `${COOKIE}=1; Path=/; HttpOnly; SameSite=Lax${maxAge === null ? "" : `; Max-Age=${maxAge}`}`;

function json(response, status, body, headers = {}) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }).end(JSON.stringify(body));
}

/** 이 모듈이 맡은 경로면 답하고 참을 준다. */
export function answerSignIn(request, response, url) {
  if (url.pathname === "/__sign-in") {
    json(response, 200, received);
    return true;
  }
  // 진짜 사이트처럼 HttpOnly·SameSite=Lax 세션 쿠키를 심는다 — 확장이 이 쿠키를 실어 보내는지를 본다.
  if (url.pathname === "/login" || url.pathname === "/logout") {
    const asked = url.searchParams.get("renewal");
    renewal = url.pathname === "/login" && RENEWALS.has(asked) ? asked : null;
    const cookie = url.pathname === "/login" ? sessionCookie(renewal === null ? null : DUE_SECONDS) : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
    response.writeHead(200, { "set-cookie": cookie, "content-type": "text/html; charset=utf-8" }).end("<!doctype html><title>사이트</title><p>사이트</p>");
    return true;
  }
  if (url.pathname !== SESSION_PATH) return false;

  const signedIn = isSignedIn(request);
  received.push({ method: request.method, signedIn, origin: request.headers.origin ?? null });
  request.resume();
  if (renewal === "down") {
    request.socket.destroy();
    return true;
  }
  const body = signedIn ? { session: { id: "1" }, user: { id: "1" } } : null;
  if (request.method === "GET") {
    json(response, 200, body === null ? null : { ...body, needsRefresh: renewal !== null });
    return true;
  }
  // provider는 쿠키를 실은 POST의 Origin을 허용 목록과 견준다.
  if (request.headers.origin !== EXTENSION_ORIGIN || renewal === "refused") {
    json(response, 403, { code: "INVALID_ORIGIN" });
    return true;
  }
  const extended = signedIn && renewal === "due";
  renewal = null;
  json(response, 200, body, extended ? { "set-cookie": sessionCookie(RENEWED_SECONDS) } : {});
  return true;
}
