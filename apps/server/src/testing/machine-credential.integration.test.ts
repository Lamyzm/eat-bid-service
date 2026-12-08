import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import {
  DrizzleAccountRepository,
  type AccountDatabase,
} from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleMachineCredentialReader } from "../modules/account/infrastructure/drizzle/drizzle-machine-credential-reader";
import { machineTokenSha256 } from "../platform/auth/machine-credential";
import { withAccountDatabase } from "../../fixtures/account.fixture";
// 운영자가 운영 DB에서 실행할 SQL을 그대로 돌린다. 문서의 절차가 실제 스키마에서 깨지지 않는다는 증거다.
import { issueSql, newMachineToken, setupSql } from "../../../../tools/ops/machine-credential.mjs";

const NOW = Temporal.Instant.from("2026-12-09T00:00:00Z");
const token = (letter: string) => `ebm_${letter.repeat(43)}`;

describe("기계 토큰 저장과 해소(ADR 0088)", () => {
  test("살아 있는 토큰만 그 principal의 기본 workspace로 해소하고, 만료·회수·없는 토큰은 null이다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api }) as unknown as AccountDatabase;
      const probe = await new DrizzleAccountRepository(database).initializeAccount({ subject: "machine-probe", workspaceName: "배포 확인" });
      const id = probe.principalId.toString();
      await owner.unsafe(`
        insert into app.machine_credential (principal_id, token_sha256, label, issued_at, expires_at, revoked_at) values
          (${id}, '${machineTokenSha256(token("A"))}', '현재', '2026-12-01T00:00:00Z', '2027-03-01T00:00:00Z', null),
          (${id}, '${machineTokenSha256(token("B"))}', '만료', '2026-09-01T00:00:00Z', '2026-12-01T00:00:00Z', null),
          (${id}, '${machineTokenSha256(token("C"))}', '회수', '2026-12-01T00:00:00Z', '2027-03-01T00:00:00Z', '2026-12-05T00:00:00Z')
      `);
      // API 역할로 읽는다. 기본 권한(default privileges)이 새 표에도 select를 준다는 것까지 함께 증명한다.
      const reader = new DrizzleMachineCredentialReader(database);

      expect(await reader.findActive(machineTokenSha256(token("A")), NOW)).toEqual(probe);
      expect(await reader.findActive(machineTokenSha256(token("B")), NOW)).toBeNull();
      expect(await reader.findActive(machineTokenSha256(token("C")), NOW)).toBeNull();
      expect(await reader.findActive(machineTokenSha256(token("D")), NOW)).toBeNull();
    });
  }, 180_000);

  test("DB가 원문·무기한·400일 넘는 토큰을 받지 않는다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api }) as unknown as AccountDatabase;
      const probe = await new DrizzleAccountRepository(database).initializeAccount({ subject: "machine-probe", workspaceName: "배포 확인" });
      const id = probe.principalId.toString();
      const insert = (hash: string, expires: string) => owner.unsafe(`
        insert into app.machine_credential (principal_id, token_sha256, label, issued_at, expires_at)
        values (${id}, '${hash}', '시험', '2026-12-01T00:00:00Z', '${expires}')
      `).then(() => "accepted", (error: { code?: string }) => error.code);

      expect(await insert(token("A").slice(0, 64).padEnd(64, "x"), "2027-01-01T00:00:00Z")).toBe("23514");
      expect(await insert(machineTokenSha256(token("A")), "2028-06-01T00:00:00Z")).toBe("23514");
      expect(await insert(machineTokenSha256(token("A")), "2026-11-01T00:00:00Z")).toBe("23514");
      expect(await insert(machineTokenSha256(token("A")), "2027-01-01T00:00:00Z")).toBe("accepted");
    });
  }, 180_000);

  test("운영 절차의 준비·발급 SQL이 실제 스키마에서 돌고, 발급한 토큰이 그 workspace로 해소된다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      await owner.unsafe(setupSql({ businessNumber: "9000000016" }));
      const created = (await owner.unsafe(`select principal_id::text, workspace_id::text from app.principal_default_workspace`))[0] as { principal_id: string; workspace_id: string };
      const issued = newMachineToken();
      await owner.unsafe(issueSql({ principalId: created.principal_id, label: "시험 발급", token: issued }));

      const resolved = await new DrizzleMachineCredentialReader(drizzle({ client: api }) as unknown as AccountDatabase)
        .findActive(machineTokenSha256(issued), NOW);
      expect(resolved?.principalId).toBe(BigInt(created.principal_id));
      expect(resolved?.workspace).toEqual({ workspaceId: BigInt(created.workspace_id), name: "배포 확인(기계)", role: "owner" });
      expect(await owner.unsafe(`select count(*)::int as count from app.registered_business where workspace_id = ${created.workspace_id}`))
        .toEqual([{ count: 1 }]);
    });
  }, 180_000);
});
