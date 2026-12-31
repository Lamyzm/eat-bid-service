/**
 * @module 책임: 읽기만 하는 짧은 세션의 수명과, 그 세션을 만드는 서버 전용 provider endpoint를 소유한다(ADR 0151).
 *
 * endpoint에 경로를 주지 않는다. provider router는 경로가 없는 endpoint를 HTTP에 열지 않으므로 서버 코드가 `auth.api`로 부를 때만 돈다.
 */
import { Temporal } from "@eatbid/domain";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { createInternalAdapter } from "better-auth/db";
import { z } from "zod";

/** 만든 시각부터 센다. 저장된 만료 시각이 어떤 이유로 늘어나도 이보다 오래 쓰지 못한다. */
export const READ_ONLY_SESSION_LIFETIME = Temporal.Duration.from({ minutes: 10 });

const bodySchema = z.object({ userId: z.string().min(1) });

export function readOnlySessionPlugin() {
  return {
    id: "eatbid-read-only-session",
    endpoints: {
      /** 이 사용자의 앞선 세션을 모두 지우고 하나를 새로 만든다. 사용자가 없으면 null이다. */
      issueReadOnlySession: createAuthEndpoint({ method: "POST", body: bodySchema }, async (context) => {
        const { adapter, generateId, internalAdapter, logger, options } = context.context;
        const user = await internalAdapter.findUserById(context.body.userId);
        if (user === null) return null;
        await internalAdapter.deleteUserSessions(user.id);
        // 만료 시각은 provider가 `expiresIn`에서 계산한다. 고객 세션의 설정을 바꾸지 않고 이 세션만 짧게 만들려고 저장 도구를 따로 하나 만든다.
        const shortLived = createInternalAdapter(adapter, {
          options: { ...options, session: { ...options.session, expiresIn: READ_ONLY_SESSION_LIFETIME.total("seconds") } },
          logger, generateId, hooks: [],
        });
        // `readOnly`는 요청 본문으로 정할 수 없는 열이라, 덮어쓰기를 허락한 이 호출로만 참이 된다.
        const session = await shortLived.createSession(user.id, false, { readOnly: true }, true);
        // 마지막 인자는 "로그인 유지 안 함"이다. 켜야 세션 확인이 갱신을 권하지 않아 화면이 갱신 요청을 보내지 않는다.
        await setSessionCookie(context, { session, user }, true);
        return { userId: user.id };
      }),
    },
  };
}
