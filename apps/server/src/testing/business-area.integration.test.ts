// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 참가제한지역 코드만 얹는다(#419).
// 여기서만 확인되는 것은 SQL이다 — 김해 사업장이 지난 투찰에서 받은 코드만 읽고 옛 개정본·남의 공고 지역은 섞지 않기, 지난 투찰이
// 없으면 운영자가 정한 지역으로 물러서기, 번호가 업체 하나로 이어지지 않으면 지역을 정하지 않기, 그리고 API 역할의 읽기 권한이다.
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import type { BusinessAreaWindow } from "../modules/procurement/application/business-area-reader";
import { DrizzleBusinessAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  conflictedBusinessNumber,
  myBusinessNumber,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const KIMHAE = 4901n;
const GYEONGNAM_ALL = 4902n;
const BUSAN = 4903n;
const YANGSAN = 4904n;
/** 참가제한지역이 아닌 체계의 코드다. 운영자 줄에 잘못 들어가도 지역으로 읽히면 안 된다(AGENTS 6). */
const OTHER_SCHEME_CODE = 4911n;

/**
 * 가나식품(7701)은 8101·8104·8105·8106·8108·8109에 넣었다. 8101의 옛 개정본 9101은 경남 전체 제한이었지만 최신 개정본 9111은
 * 김해시라 옛 지역은 세지 않는다. 8106은 김해시와 양산시가 함께 붙은 공고라 양산시는 단독 지역 공고에 넣은 코드가 아니다(#724).
 * 남(7702)만 넣은 8102·8107은 부산 제한이다. 8108은 제한지역이 관측되지 않았다.
 */
async function placeAreas(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
    overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
                                   (4910, 'eat:auction-location-sido', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (${KIMHAE}, 4900, '15653'), (${GYEONGNAM_ALL}, 4900, '15000'), (${BUSAN}, 4900, '02000'), (${YANGSAN}, 4900, '15659'),
                                   (${OTHER_SCHEME_CODE}, 4910, '15653');
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (${KIMHAE}, '경남/김해시', 'und', '2026-09-05T00:00:00Z', 6101),
           (${GYEONGNAM_ALL}, '경남/전체', 'und', '2026-09-05T00:00:00Z', 6101),
           (${BUSAN}, '부산/전체', 'und', '2026-09-05T00:00:00Z', 6101),
           (${YANGSAN}, '경남/양산시', 'und', '2026-09-05T00:00:00Z', 6101);
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (9101, ${GYEONGNAM_ALL}, 'eligibility_area'), (9111, ${KIMHAE}, 'eligibility_area'),
           (9104, ${KIMHAE}, 'eligibility_area'), (9105, ${KIMHAE}, 'eligibility_area'),
           (9106, ${KIMHAE}, 'eligibility_area'), (9106, ${YANGSAN}, 'eligibility_area'), (9109, ${KIMHAE}, 'eligibility_area'),
           (9102, ${BUSAN}, 'eligibility_area'), (9107, ${BUSAN}, 'eligibility_area');
  `);
}

const businessAreaDatabase = disposableDatabase({
  task: "issue419-business-area",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: placeAreas }),
});

/** 2026-12-09 요청의 열두 달 창이다. 픽스처의 개찰은 모두 2026-09다. */
const lastYear: BusinessAreaWindow = {
  openedFrom: Temporal.Instant.from("2025-12-09T05:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-12-09T05:00:00Z"),
};

const kimhae = { codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
const yangsan = { codeValueId: YANGSAN, code: "15659", scheme: "eat:eligibility-area", label: "경남/양산시" };

describe("사업장 지역 PostgreSQL 조회(#419)", () => {
  test("김해 사업장은 지난 투찰의 김해시 코드 하나만 받고, 지난 투찰이 없으면 운영자 지역, 둘 다 없으면 정하지 않는다", async () => {
    await businessAreaDatabase.withDatabase(async ({ api, owner }) => {
      const account = await new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase)
        .initializeAccount({ subject: "grandfather-419", workspaceName: "청솔" });
      const workspaceId = account.workspace.workspaceId;
      const [mine, unobserved, conflicted] = await owner<{ registered_business_id: string }[]>`
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at)
        values (${workspaceId.toString()}, ${myBusinessNumber}, ${account.principalId.toString()}, '2026-12-01T00:00:00Z'),
               (${workspaceId.toString()}, ${unobservedBusinessNumber}, ${account.principalId.toString()}, '2026-12-02T00:00:00Z'),
               (${workspaceId.toString()}, ${conflictedBusinessNumber}, ${account.principalId.toString()}, '2026-12-03T00:00:00Z')
        returning registered_business_id`;
      const id = (row: { registered_business_id: string } | undefined) => BigInt(row!.registered_business_id);
      // 지난 투찰이 있는 사업장에 운영자가 부산을 적어도 관측이 앞선다. 투찰이 없는 사업장의 운영자 줄에 섞인 다른 체계 코드는 버린다.
      await owner.unsafe(`
        insert into app.registered_business_eligibility_area
          (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
        values (${id(mine)}, ${BUSAN}, ${account.principalId}),
               (${id(unobserved)}, ${KIMHAE}, ${account.principalId}),
               (${id(unobserved)}, ${OTHER_SCHEME_CODE}, ${account.principalId});
      `);

      const reader = new DrizzleBusinessAreaReader(drizzle({ client: api }) as unknown as AccountDatabase);
      expect(await reader.read(workspaceId, lastYear)).toEqual([
        // 넣을 공고 지역은 함께 붙은 양산시까지 받고, 단독 지역 공고에 넣은 코드는 김해시뿐이다.
        { registeredBusinessId: id(mine), source: "past-bids", areas: [kimhae, yangsan], soleAreaIds: [KIMHAE] },
        { registeredBusinessId: id(unobserved), source: "operator", areas: [kimhae] },
        // 번호가 업체 둘을 가리키면 어느 쪽의 투찰로도 지역을 정하지 않는다.
        { registeredBusinessId: id(conflicted), source: "unset", areas: [] },
      ]);

      // 창 밖의 투찰은 세지 않는다. 그러면 운영자가 적은 부산으로 물러선다.
      const afterSeptember: BusinessAreaWindow = { ...lastYear, openedFrom: Temporal.Instant.from("2026-10-01T00:00:00Z") };
      expect((await reader.read(workspaceId, afterSeptember))[0]).toEqual({
        registeredBusinessId: id(mine),
        source: "operator",
        areas: [{ codeValueId: BUSAN, code: "02000", scheme: "eat:eligibility-area", label: "부산/전체" }],
      });

      // 사업장을 등록하지 않은 계정은 빈 목록이다.
      const empty = await new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase)
        .initializeAccount({ subject: "empty-419", workspaceName: "빈 계정" });
      expect(await reader.read(empty.workspace.workspaceId, lastYear)).toEqual([]);
    });
  }, 240_000);
});
