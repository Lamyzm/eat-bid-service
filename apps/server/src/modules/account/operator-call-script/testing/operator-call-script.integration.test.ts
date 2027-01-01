// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할이 글을 실제로 쓰고 같은 글로 다시 읽는 일과, 두 사람이 함께 고칠 때의
// 잠금이다(ADR 0158). 글은 지어낸 예시다.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { DrizzleAccountRepository, type AccountDatabase } from "../../infrastructure/drizzle/drizzle-account-repository";
import { CallScripts } from "../application/call-script";
import { DrizzleCallScriptStore } from "../infrastructure/drizzle/drizzle-call-script-store";

const AT = Temporal.Instant.from("2027-01-04T01:00:00Z");
const scriptOf = (text: string) => ({
  steps: [{ title: "첫째", text }],
  replies: [{ heard: "예시 \"대답\"", text: "예시 답", result: "refused" as const }, { heard: "다른 대답", text: "다른 답", result: null }],
});

describe("통화 글 PostgreSQL 경계", () => {
  test("쓴 적이 없으면 null이고, 두 사람이 같은 글에서 고치면 먼저 저장한 글을 지키며, 앞 글은 지우지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const database = drizzle({ client: api });
      const accounts = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const me = (await accounts.initializeAccount({ subject: "call-script-me", workspaceName: "내 워크스페이스" })).principalId;
      const colleague = (await accounts.initializeAccount({ subject: "call-script-colleague", workspaceName: "내 워크스페이스" })).principalId;
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const scripts = new CallScripts(unitOfWork, new DrizzleCallScriptStore(), fixedClock(AT));
      const save = (basedOnChangeId: bigint | null, text: string, principalId: bigint) =>
        Effect.runPromise(scripts.save({ basedOnChangeId, script: scriptOf(text), principalId }));

      expect(await Effect.runPromise(scripts.read())).toBeNull();
      const first = await save(null, "예시 문장 {업체}", me);
      expect(first).toMatchObject({ kind: "saved", current: { script: scriptOf("예시 문장 {업체}"), changedAt: AT, changedByPrincipalId: me } });
      expect(await Effect.runPromise(scripts.read())).toEqual(first.current);

      const both = await Promise.all([save(first.current.changeId, "내 글", me), save(first.current.changeId, "동료 글", colleague)]);
      const saved = both.find((outcome) => outcome.kind === "saved");
      const late = both.find((outcome) => outcome.kind === "changed-meanwhile");
      expect(late?.current).toEqual(saved?.current as never);
      expect(await Effect.runPromise(scripts.read())).toEqual(saved?.current as never);
      // 아무도 쓰지 않은 줄 알고 저장해도 덮어쓰지 않는다.
      expect((await save(null, "처음 쓰는 글", colleague)).kind).toBe("changed-meanwhile");
      expect(await owner.unsafe("select 1 from app.operator_call_script_change")).toHaveLength(2);
    });
  }, 120_000);
});
