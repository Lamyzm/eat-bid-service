// docker PostgreSQL이 필요한 통합 테스트다. 운영자 연락처 한 줄과 워크스페이스 전화번호를 API 역할로 쓰고 읽어 SQL·제약·권한을 고정한다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleContactRepository } from "../modules/account/infrastructure/drizzle/drizzle-contact-repository";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";

const seed = `
  insert into app.principal (principal_id) overriding system value values (1), (2);
  insert into app.workspace (workspace_id, name) overriding system value values (1, '해들 계정'), (2, '다른 계정');
  insert into app.workspace_membership (workspace_id, principal_id, role) values (1, 1, 'owner'), (2, 2, 'owner');
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "contact-settings",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

// 시험용 자리표시 값이다. 진짜 번호·계좌는 fixture에 넣지 않는다.
const bankAccount = { bankName: "시험은행", accountNumber: "000-0000-0000", accountHolder: "시험" };

/** 거부를 붙잡아 메시지를 돌려준다. 거부가 없으면 빈 문자열이라 기대 문자열을 담지 못해 test가 실패한다. */
async function rejection(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    const cause = (error as { cause?: unknown }).cause;
    return [error instanceof Error ? error.message : String(error), cause instanceof Error ? cause.message : ""].join(" ");
  }
  return "";
}

describe("연락처 설정 PostgreSQL 경계", () => {
  test("운영자 연락처는 한 줄이고 넣기 전엔 비어 있으며 다시 넣으면 그 줄을 바꾼다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const repository = new DrizzleContactRepository(drizzle({ client: api }));

      expect(await repository.readOperatorContact()).toEqual({
        contact: { phoneNumber: null, bankAccount: null },
        updatedAt: null,
        updatedByPrincipalId: null,
      });

      const first = await repository.replaceOperatorContact({
        contact: { phoneNumber: "010-0000-0000", bankAccount },
        actorPrincipalId: 1n,
      });
      expect(first.contact).toEqual({ phoneNumber: "010-0000-0000", bankAccount });
      expect(first.updatedByPrincipalId).toBe(1n);
      expect(first.updatedAt).not.toBeNull();

      const cleared = await repository.replaceOperatorContact({
        contact: { phoneNumber: null, bankAccount: null },
        actorPrincipalId: 2n,
      });
      expect(cleared.contact).toEqual({ phoneNumber: null, bankAccount: null });
      expect(cleared.updatedByPrincipalId).toBe(2n);
      expect(await repository.readOperatorContact()).toEqual(cleared);

      const count = await owner`select count(*)::int as count from app.operator_contact_setting`;
      expect(count[0]?.count).toBe(1);
    });
  }, 300_000);

  test("두 번째 줄과 반쪽 계좌는 DB가 거절한다", async () => {
    await withDatabase(async ({ owner }) => {
      expect(await rejection(() => owner`
        insert into app.operator_contact_setting (singleton, updated_at, updated_by_principal_id) values (false, now(), 1)
      `)).toContain("operator_contact_setting_singleton");
      expect(await rejection(() => owner`
        insert into app.operator_contact_setting (bank_name, updated_at, updated_by_principal_id) values ('시험은행', now(), 1)
      `)).toContain("operator_contact_setting_bank_complete");
      expect(await rejection(() => owner`
        insert into app.operator_contact_setting (phone_number, updated_at, updated_by_principal_id) values (' ', now(), 1)
      `)).toContain("operator_contact_setting_values_present");
    });
  }, 300_000);

  test("전화번호는 계정마다 하나이고 남의 계정 번호는 읽히지 않으며 null이면 지운다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const repository = new DrizzleContactRepository(drizzle({ client: api }));

      expect(await repository.readWorkspaceContactPhone(1n)).toBeNull();
      expect(await repository.replaceWorkspaceContactPhone({ workspaceId: 1n, phoneNumber: "010-1111-2222", actorPrincipalId: 1n }))
        .toBe("010-1111-2222");
      expect(await repository.replaceWorkspaceContactPhone({ workspaceId: 1n, phoneNumber: "010-3333-4444", actorPrincipalId: 1n }))
        .toBe("010-3333-4444");
      expect(await repository.readWorkspaceContactPhone(1n)).toBe("010-3333-4444");
      expect(await repository.readWorkspaceContactPhone(2n)).toBeNull();

      expect(await repository.replaceWorkspaceContactPhone({ workspaceId: 1n, phoneNumber: null, actorPrincipalId: 1n }))
        .toBeNull();
      const remaining = await owner`select count(*)::int as count from app.workspace_contact_phone`;
      expect(remaining[0]?.count).toBe(0);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("운영자는 고객 번호를 고객마다 읽고, 번호 없는 고객과 없는 고객을 가른다(#682)", async () => {
    await withDatabase(async ({ api }) => {
      const repository = new DrizzleContactRepository(drizzle({ client: api }));

      await repository.replaceWorkspaceContactPhone({ workspaceId: 1n, phoneNumber: "010-5555-6666", actorPrincipalId: 1n });
      expect(await repository.readCustomerContact(1n)).toEqual({ phoneNumber: "010-5555-6666", contactName: null });
      expect(await repository.readCustomerContact(2n)).toEqual({ phoneNumber: null, contactName: null });
      expect(await repository.readCustomerContact(99n)).toBeNull();
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
