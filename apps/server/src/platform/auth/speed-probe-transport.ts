/**
 * @module 책임: 점검 계정의 세션을 클러스터 안의 호출자에게 쿠키로 내준다(ADR 0151).
 *
 * Nest 앞의 Express에 붙인다. 서버 간 요청에는 Origin이 없어 Nest의 Origin 검사가 거절하고, 그 검사에 예외를 두면 화면 요청까지 느슨해진다.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { internalOperations } from "@eatbid/contracts";
import type { Express, Request, Response } from "express";
import { problemForStatus } from "../http/problem-details.filter";
import type { RedactingJsonLogger } from "../logging/logging.module";
import { requestIdOf } from "../request-context/request-context.middleware";
import type { AuthInstance } from "./auth-instance";
import { PRIVATE_CACHE_CONTROL } from "./private-response.middleware";

const operation = internalOperations.issueSpeedProbeSession;

export interface SpeedProbeTransport {
  readonly auth: AuthInstance | null;
  /** 없으면 기능이 꺼진 배포다. 경로를 붙이지 않아 없는 주소와 똑같이 404로 답한다. */
  readonly token: string | null;
  readonly findSubject: () => Promise<string | null>;
  readonly logger: RedactingJsonLogger;
}

/** 길이가 다르면 `timingSafeEqual`이 던져 길이가 드러난다. 같은 길이로 해시해 견준다. */
function tokenMatches(presented: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(presented), digest(expected));
}

function bearerTokenOf(request: Request): string | null {
  return /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1] ?? null;
}

export function mountSpeedProbeTransport(application: Express, { auth, token, findSubject, logger }: SpeedProbeTransport): void {
  if (auth === null || token === null) return;

  const issue = async (request: Request): Promise<{ readonly status: 204; readonly cookies: readonly string[] } | { readonly status: 401 | 409 }> => {
    const presented = bearerTokenOf(request);
    if (presented === null || !tokenMatches(presented, token)) return { status: 401 };
    const userId = await findSubject();
    if (userId === null) return { status: 409 };
    const { headers, response } = await auth.api.issueReadOnlySession({ body: { userId }, returnHeaders: true });
    return response === null ? { status: 409 } : { status: 204, cookies: headers.getSetCookie() };
  };

  application.post(operation.path, async (request: Request, response: Response): Promise<void> => {
    response.setHeader("cache-control", PRIVATE_CACHE_CONTROL);
    try {
      const result = await issue(request);
      logger.probeSession({ status: result.status });
      if (result.status === 204) response.status(204).setHeader("set-cookie", result.cookies).end();
      else response.status(result.status).type("application/problem+json").send(problemForStatus(result.status, requestIdOf(request)));
    } catch (error) {
      logger.probeSession({ status: 503, error });
      response.status(503).type("application/problem+json").send(problemForStatus(503, requestIdOf(request)));
    }
  });
}
