// docker PostgreSQL이 필요한 통합 테스트다. 값 계산 대상 view(`app.learned_pick_value_target`)가 서버의 두 규칙 — 이용권 판정,
// 사업자번호→업체 대조(`readBusinesses`) — 과 같은 답을 내는지 계정마다 견준다(ADR 0089 결정 6, ADR 0118).
// view는 이 규칙을 SQL로 다시 적은 것이라, 한쪽만 바뀌면 서버가 값을 내는 업체와 dataplane이 계산한 업체가 갈린다.
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { DrizzleAccountPassStore } from "../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import { AccountLearnedFirmReader } from "../modules/procurement/application/account-learned-firm";
import { DrizzleLearnedPickDesignationStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { connectTestSql, disposableDatabase, expectDenied, type TestSql } from "../../fixtures/disposable-database.fixture";
import {
  conflictedBusinessNumber,
  MY_SUPPLIER_PARTY_ID,
  myBusinessNumber,
  observeConflictingSupplier,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const HAEDEUL = MY_SUPPLIER_PARTY_ID;
const YEOUBI = 7703n;

const targetDatabase = disposableDatabase({
  task: "issue379-value-target",
  migrationApplyCount: 1,
  seed: seedOwnBid,
});

type PassShape = "live" | "none" | "canceled" | "expired" | "future";

type TargetRow = Readonly<{ workspace_id: string; registered_business_id: string; supplier_party_id: string; source: string }>;

/** 이용권 줄 하나를 심는다. 경계에서 갈리지 않게 지금에서 하루 넘게 떨어진 기간만 쓴다. */
async function grantPass(owner: TestSql, workspaceId: bigint, principalId: bigint, shape: PassShape): Promise<void> {
  if (shape === "none") return;
  const [startsAt, endsAt] = {
    live: ["now() - interval '2 days'", "now() + interval '30 days'"],
    canceled: ["now() - interval '2 days'", "now() + interval '30 days'"],
    expired: ["now() - interval '40 days'", "now() - interval '2 days'"],
    future: ["now() + interval '2 days'", "now() + interval '30 days'"],
  }[shape];
  await owner.unsafe(`
    insert into app.account_pass
      (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at, canceled_at, canceled_by_principal_id)
    values (${workspaceId}, ${startsAt}, ${endsAt}, 'pilot', ${principalId}, now(),
            ${shape === "canceled" ? "now()" : "null"}, ${shape === "canceled" ? String(principalId) : "null"})
  `);
}

describe("값 계산 대상 view", () => {
  test("이용권 계정의 업체로 이어진 등록 사업장을 모두 내고 값 받는 업체 지정은 보지 않으며, dataplane은 view와 자리의 지역만 읽는다(#827, #1594)", async () => {
    await targetDatabase.withDatabase(async ({ api, owner, dataplaneUrl }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const accounts = new AccountLearnedFirmReader(
        new DrizzleRegisteredBusinessReader(),
        new DrizzleLearnedPickDesignationStore(),
      );
      const passes = new DrizzleAccountPassStore(database as never);

      type Scenario = { readonly name: string; readonly numbers: readonly string[]; readonly pass: PassShape; readonly designate?: bigint; readonly revokeAll?: true };
      const scenarios: readonly Scenario[] = [
        // 사업장 둘이 모두 대상이다. 지정(해들)이 있어도 여우비를 빼지 않는다.
        { name: "지정", numbers: [conflictedBusinessNumber, myBusinessNumber], pass: "live", designate: HAEDEUL },
        // 같은 번호를 다른 계정도 등록했다. 막지 않는다(#473).
        { name: "같은 번호", numbers: [myBusinessNumber], pass: "live" },
        // 아직 eaT에 안 나온 번호는 업체를 정할 수 없어 건너뛴다.
        { name: "미관측 먼저", numbers: [unobservedBusinessNumber, conflictedBusinessNumber], pass: "live" },
        // 지정 업체가 이 계정 등록에 없어도 등록 사업장 그대로다.
        { name: "빠진 지정", numbers: [myBusinessNumber], pass: "live", designate: YEOUBI },
        { name: "이용권 없음", numbers: [myBusinessNumber], pass: "none" },
        { name: "취소", numbers: [myBusinessNumber], pass: "canceled" },
        { name: "만료", numbers: [myBusinessNumber], pass: "expired" },
        { name: "시작 전", numbers: [myBusinessNumber], pass: "future" },
        { name: "등록 회수", numbers: [myBusinessNumber], pass: "live", revokeAll: true },
      ];
      const workspaces: bigint[] = [];
      for (const [index, scenario] of scenarios.entries()) {
        const resolved = await account.initializeAccount({ subject: `issue379-${index}`, workspaceName: scenario.name });
        const workspaceId = resolved.workspace.workspaceId;
        workspaces.push(workspaceId);
        for (const businessNumber of scenario.numbers) {
          const registered = await account.registerBusiness({ workspaceId, principalId: resolved.principalId, businessNumber });
          if (registered.kind !== "registered") throw new Error(`${scenario.name} 등록 실패: ${registered.kind}`);
          if (scenario.revokeAll) {
            await account.revokeBusiness({
              workspaceId,
              registeredBusinessId: registered.business.registeredBusinessId,
              actorPrincipalId: resolved.principalId,
            });
          }
        }
        await grantPass(owner, workspaceId, resolved.principalId, scenario.pass);
        if (scenario.designate !== undefined) {
          await owner`
            insert into app.learned_pick_designation
              (workspace_id, supplier_party_id, designated_at, designated_by_principal_id, cause)
            values (${workspaceId}, ${scenario.designate}, now(), ${resolved.principalId}, 'operator')`;
        }
      }

      /** 계정 → 그 계정의 대상 줄(`등록 사업장:업체:source`)이다. 서버 규칙으로 기대를 만들고 view와 견준다. */
      const compare = async (): Promise<ReadonlyMap<bigint, readonly string[]>> => {
        const [clock] = await owner<{ now: string }[]>`
          select to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as now`;
        const at = Temporal.Instant.from(clock!.now);
        const expected = new Map<bigint, string[]>();
        for (const workspaceId of workspaces) {
          if (!await passes.holdsActivePass({ workspaceId, at })) continue;
          const businesses = await unitOfWork.run((transaction) => accounts.readBusinesses(transaction, workspaceId));
          const lines = businesses.flatMap((business) => business.supplierPartyId === null
            ? []
            : [`${business.registeredBusinessId}:${business.supplierPartyId}:registered`]);
          if (lines.length > 0) expected.set(workspaceId, lines.sort());
        }
        const rows = await owner<TargetRow[]>`
          select workspace_id::text, registered_business_id::text, supplier_party_id::text, source
            from app.learned_pick_value_target`;
        const actual = new Map<bigint, string[]>();
        for (const row of rows) {
          const workspaceId = BigInt(row.workspace_id);
          actual.set(workspaceId, [...actual.get(workspaceId) ?? [], `${row.registered_business_id}:${row.supplier_party_id}:${row.source}`].sort());
        }
        expect(actual).toEqual(expected);
        return actual;
      };
      const firmsOf = (lines: readonly string[] | undefined) => (lines ?? []).map((line) => BigInt(line.split(":")[1]!)).sort();

      const before = await compare();
      // 시나리오가 실제로 각 갈래를 밟았는지 본다 — 둘 다 비어 있어도 위 비교는 통과한다.
      const [designated, sameNumber, unobservedFirst, droppedDesignation] = workspaces;
      expect([...before.keys()].sort()).toEqual([designated!, sameNumber!, unobservedFirst!, droppedDesignation!].sort());
      expect(firmsOf(before.get(designated!))).toEqual([YEOUBI, HAEDEUL].sort());
      expect(firmsOf(before.get(sameNumber!))).toEqual([HAEDEUL]);
      expect(firmsOf(before.get(unobservedFirst!))).toEqual([YEOUBI]);
      expect(firmsOf(before.get(droppedDesignation!))).toEqual([HAEDEUL]);

      // 하이픈 표기로 같은 번호의 다른 업체가 관측되면 그 번호는 어느 업체로도 잇지 않는다(서버의 evidence-conflict).
      await observeConflictingSupplier(owner);
      const after = await compare();
      expect(after.has(unobservedFirst!)).toBe(false);
      expect(firmsOf(after.get(designated!))).toEqual([HAEDEUL]);
      const afterLines = [...after.values()].reduce((total, lines) => total + lines.length, 0);

      // dataplane은 view를 읽고 바닥 표(이용권·사업장·지정)의 나머지 열에는 닿지 않는다. view는 소유자 권한으로 읽는다.
      const dataplane = connectTestSql(dataplaneUrl, {
        max: 1,
        connect_timeout: 2,
        connection: { statement_timeout: 5_000, lock_timeout: 2_000 },
      });
      try {
        expect(await dataplane`select count(*)::int as count from app.learned_pick_value_target`)
          .toEqual<object[]>([{ count: afterLines }]);
        // 값 지연 감시가 읽는 `target_since`는 그 줄을 바꿀 수 있는 사건 중 가장 늦은 시각이다 — 사업장 등록보다 이르지 않다(#628).
        expect(await dataplane`
          select count(*)::int as count from app.learned_pick_value_target where target_since is null`)
          .toEqual<object[]>([{ count: 0 }]);
        expect(await owner`
          select bool_and(target.target_since >= business.registered_at) as covers
            from app.learned_pick_value_target target
            join app.registered_business business on business.registered_business_id = target.registered_business_id`)
          .toEqual<object[]>([{ covers: true }]);
        // 값을 만들 공고를 자리의 지역으로 고르려고 자리는 네 열만 읽는다. 넣고 뺀 운영자와 품목은 열지 않는다(ADR 0156 결정 14).
        expect(await dataplane`select workspace_id, region_code_value_id, added_at, removed_at from app.account_seat`).toHaveLength(0);
        await expectDenied("dataplane seat item read", () => dataplane`select item_code_value_id from app.account_seat`);
        await expectDenied("dataplane seat operator read", () => dataplane`select added_by_principal_id from app.account_seat`);
        await expectDenied("dataplane pass read", () => dataplane`select * from app.account_pass`);
        await expectDenied("dataplane registration read", () => dataplane`select * from app.registered_business`);
        await expectDenied("dataplane designation read", () => dataplane`select * from app.learned_pick_designation`);
      } finally {
        await dataplane.end({ timeout: 1 }).catch(() => undefined);
      }
    });
    await targetDatabase.expectOwnedContainersCleanedUp();
  }, 180_000);
});
