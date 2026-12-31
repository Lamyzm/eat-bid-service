/**
 * @module 책임: provider 원문 인증 전송을 body parser 앞 Express slot에 붙이고, 인증을 켜지 않은 배포가
 * 로그인 가능한 것처럼 보이지 않게 닫는다. 로그인 실패를 셀 수 있게 기록하는 일도 이 자리가 맡는다.
 */
import { toNodeHandler } from "better-auth/node";
import type { Express, NextFunction, Request as ExpressRequest, Response as ExpressResponse } from "express";
import { problemForStatus } from "../http/problem-details.filter";
import type { RedactingJsonLogger, SignInFailureReason } from "../logging/logging.module";
import { requestIdOf } from "../request-context/request-context.middleware";
import { AUTH_BASE_PATH, SIGN_IN_FAILURE_PATH, type AuthInstance } from "./auth-instance";
import { isReadOnlySession, readProviderSession } from "./better-auth-session-authenticator";
import { webHeadersOf } from "./request-headers";

// Better Auth handler는 요청 본문을 스스로 읽는다. `express.json()` 뒤에 서면 이미 소비된 stream을 만나
// 서명·상태 검증이 통째로 실패하므로 이 mount는 파서 앞 slot에만 놓는다.
const authRoutePattern = `${AUTH_BASE_PATH}/*path`;

const CALLBACK_PATH_PREFIX = `${AUTH_BASE_PATH}/callback/`;

/** Google에서 돌아온 요청이 우리 쪽 장애로 끝났을 때 보내는 로그인 화면이다. */
const SIGN_IN_ERROR_LOCATION = `${SIGN_IN_FAILURE_PATH}?error=internal_server_error`;

// 상대 주소를 읽는 데만 쓰는 바탕이다. 실제 origin은 이 판정에 쓰이지 않는다.
const LOCATION_BASE = "http://location.invalid";

/** provider가 붙인 오류 코드를 우리가 정한 갈래로만 옮긴다. 코드는 주소에서 온 값이라 원문을 기록하지 않는다. */
function signInFailureReason(code: string): SignInFailureReason {
  if (code === "access_denied") return "cancelled";
  if (code === "invalid_code") return "token_exchange";
  if (code.startsWith("state_") || code === "please_restart_the_process") return "state";
  return "other";
}

/**
 * provider는 로그인 실패를 상태 코드가 아니라 로그인 화면으로 가는 이동(302)으로 알린다. 그래서 요청 기록만으로는 성공과 실패가 같아
 * 보인다. 이동할 곳이 로그인 화면일 때만 실패로 센다 — 로그인에 성공해 돌아가는 화면의 주소에도 `error`가 있을 수 있다.
 *
 * 세션을 저장하지 못한 것처럼 provider가 이동으로 바꾸지 않는 오류는 500으로 끝난다. 주소창으로 연 요청이라 그대로 두면 사용자가 빈
 * 화면에 남으므로 같은 안내로 보낸다(보던 화면은 잃는다). 원인은 provider가 `auth_provider`로 따로 남긴다.
 */
function withSignInFailure(auth: AuthInstance, logger: RedactingJsonLogger) {
  return async (request: Request): Promise<Response> => {
    const response = await auth.handler(request);
    if (request.method !== "GET" || !new URL(request.url).pathname.startsWith(CALLBACK_PATH_PREFIX)) return response;
    if (response.status >= 500) {
      logger.signInFailure("other");
      return new Response(null, {
        status: 302,
        headers: { location: SIGN_IN_ERROR_LOCATION },
      });
    }
    const location = response.headers.get("location");
    if (location !== null && URL.canParse(location, LOCATION_BASE)) {
      const { pathname, searchParams } = new URL(location, LOCATION_BASE);
      const code = searchParams.get("error");
      if (pathname === SIGN_IN_FAILURE_PATH && code !== null) logger.signInFailure(signInFailureReason(code));
    }
    return response;
  };
}

/** 화면이 세션을 확인하는 GET이다. 저장소의 세션을 바꾸지 않는다(`deferSessionRefresh`). */
const SESSION_READ_PATH = `${AUTH_BASE_PATH}/get-session`;

/**
 * 읽기 전용 세션은 provider 전송에서 세션 확인 하나만 할 수 있다(ADR 0151). provider는 이 표시를 모르므로 우리가 먼저 거절한다. 허용할 하나를 적고
 * 나머지를 모두 거절해, provider를 올려 경로가 늘어도 저절로 막힌다.
 *
 * 세션 쿠키가 없는 요청(로그인 시작)은 저장소를 읽지 않고 지나간다. 판정하지 못하면 503으로 닫는다. 세션의 나이와 관계없이 같은 규칙을 쓴다.
 * Google에서 돌아온 요청만은 주소창으로 연 것이라 503 대신 `withSignInFailure`와 같은 안내로 보내고 실패로 센다.
 */
function refuseReadOnlySession(auth: AuthInstance, logger: RedactingJsonLogger) {
  return async (request: ExpressRequest, response: ExpressResponse, next: NextFunction): Promise<void> => {
    if (request.method === "GET" && request.path === SESSION_READ_PATH) return next();
    let status: 403 | 503;
    try {
      const session = await readProviderSession(auth, webHeadersOf(request));
      if (session === null || !isReadOnlySession(session)) return next();
      status = 403;
    } catch {
      // 원인은 provider가 `auth_provider`로 남긴다.
      if (request.method === "GET" && request.path.startsWith(CALLBACK_PATH_PREFIX)) {
        logger.signInFailure("other");
        response.redirect(302, SIGN_IN_ERROR_LOCATION);
        return;
      }
      status = 503;
    }
    response.status(status).type("application/problem+json").send(problemForStatus(status, requestIdOf(request)));
  };
}

export function createAuthTransportMount(
  auth: AuthInstance | null,
  logger: RedactingJsonLogger,
): (application: Express) => void {
  return (application: Express): void => {
    if (auth === null) {
      // 404로 두면 "경로가 없다"로 읽혀 배포 설정 누락이 오래 숨는다. 없는 것은 경로가 아니라 의존성이다.
      application.all([AUTH_BASE_PATH, authRoutePattern], (request: ExpressRequest, response: ExpressResponse): void => {
        response.status(503).type("application/problem+json").send(
          problemForStatus(503, requestIdOf(request)),
        );
      });
      return;
    }
    application.all([AUTH_BASE_PATH, authRoutePattern], refuseReadOnlySession(auth, logger), toNodeHandler(withSignInFailure(auth, logger)));
  };
}
