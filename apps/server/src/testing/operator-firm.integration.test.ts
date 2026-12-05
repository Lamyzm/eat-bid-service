// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 업체 이름·하한율·참가제한지역 코드만 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 업체마다 최근 명단 이름 한 줄로 찾는 검색, LIKE 와일드카드를 글자로 읽기, 관측 번호 앞부분
// 맞추기, 맞춤 창의 회차마다 최신 개정본 하나의 지역만 세기, 그리고 API 역할로 최근 본 업체를 남기고 잘라 내는 권한이다.
import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import type { FirmMarketWindow, FirmSearchQuery } from "../modules/procurement/application/operator-firm-reader";
import { DrizzleOperatorFirmReader } from "../modules/procurement/infrastructure/drizzle/drizzle-operator-firm-reader";
import {
  DrizzleOperatorRecentFirmStore,
  type OperatorRecentFirmDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-operator-recent-firm-store";
import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { conflictedBusinessNumber, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

const KIMHAE = 4901n;
const GYEONGNAM_ALL = 4902n;
const MINE = 7701n;
const RIVAL = 7702n;
const UNSEEN = 7703n;

/**
 * 7701은 8101·8104·8105·8108에 하한 90으로 넣었다(8106은 하한 88, 8109는 예정가격 미관측이라 빠진다). 8101의 최신 개정본은
 * 9111이라 옛 개정본 9101의 지역(경남 전체)은 세지 않는다. 7701의 최근 이름은 `가나식품`이고 8101 명단에서만 옛 이름이다.
 * 7702의 이름에는 `%`가 들어 있어 와일드카드가 글자로 읽히는지 가른다.
 */
async function placeFirms(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
    overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (${KIMHAE}, 4900, '15653'), (${GYEONGNAM_ALL}, 4900, '15000');
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (${KIMHAE}, '경남/김해시', 'und', '2026-09-05T00:00:00Z', 6101),
           (${GYEONGNAM_ALL}, '경남/전체', 'und', '2026-09-05T00:00:00Z', 6101);
    update core.auction_revision set floor_rate = 90.000 where auction_attempt_id in (8101, 8102, 8104, 8105, 8108, 8109);
    update core.auction_revision set floor_rate = 88.000, planned_amount = 490000.00 where auction_attempt_id = 8106;
    update core.auction_revision set planned_amount = 490000.00 where auction_revision_id in (9104, 9105, 9108);
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (9101, ${GYEONGNAM_ALL}, 'eligibility_area'), (9111, ${KIMHAE}, 'eligibility_area'),
           (9104, ${KIMHAE}, 'eligibility_area'), (9105, ${KIMHAE}, 'eligibility_area'),
           (9105, ${GYEONGNAM_ALL}, 'eligibility_area'), (9106, ${GYEONGNAM_ALL}, 'eligibility_area'),
           (9109, ${KIMHAE}, 'eligibility_area');
    update core.bid_submission set supplier_label = case when auction_revision_id = 9101 then '옛상호' else '가나식품' end
     where supplier_party_id = ${MINE};
    update core.bid_submission set supplier_label = '가나식품%상회' where supplier_party_id = ${RIVAL};
  `);
}

const operatorFirmDatabase = disposableDatabase({
  task: "issue251-operator-firm",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: placeFirms }),
});

/** 2026-10 맞춤 창의 마지막 달인 9월만 담는다. 픽스처의 개찰이 모두 9월이다. */
const september: FirmMarketWindow = {
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  openedFrom: Temporal.Instant.from("2026-08-31T15:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-09-30T15:00:00Z"),
};

const nameQuery = (text: string, labelSince = "2026-01-01T00:00:00Z"): FirmSearchQuery => ({
  term: { kind: "name", text },
  labelSince: Temporal.Instant.from(labelSince),
  limit: 20,
});

describe("운영자 업체 PostgreSQL 조회", () => {
  test("API 역할로 업체 하나의 이름·번호와 창 안 하한 90 회차의 참가제한지역을 공고가 많은 지역부터 읽는다", async () => {
    await operatorFirmDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleOperatorFirmReader(drizzle({ client: api }));
      const mine = await reader.read(MINE, september);
      expect(mine).toEqual({
        supplierPartyId: MINE,
        supplierLabel: "가나식품",
        businessNumber: myBusinessNumber,
        market: {
          rounds: 4,
          areas: [
            { area: { codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, rounds: 3 },
            { area: { codeValueId: GYEONGNAM_ALL, code: "15000", scheme: "eat:eligibility-area", label: "경남/전체" }, rounds: 1 },
          ],
        },
      });
      // 넣은 공고가 없는 업체는 지역 없이 0이다. 없는 업체는 null이다.
      expect(await reader.read(UNSEEN, september)).toMatchObject({ businessNumber: conflictedBusinessNumber, supplierLabel: null, market: { rounds: 0, areas: [] } });
      expect(await reader.read(999_999n, september)).toBeNull();
    });
  }, 240_000);

  test("이름 일부로 찾고 이름이 똑같은 업체를 먼저 내며 검색어의 %는 글자로 읽는다", async () => {
    await operatorFirmDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleOperatorFirmReader(drizzle({ client: api }));
      // 후보는 가장 최근 명단 한 줄(7701은 8109의 9109)의 개찰 시각과 그 개정본의 제한지역을 싣는다. 8109는 예정가격이 없어 맞춤
      // 회차에는 들지 않지만 후보를 가르는 재료로는 그대로 쓴다.
      const [mine] = await reader.search(nameQuery("가나식품"));
      expect(mine).toEqual({
        supplierPartyId: MINE,
        supplierLabel: "가나식품",
        businessNumber: myBusinessNumber,
        lastOpenedAt: Temporal.Instant.from("2026-09-13T05:00:00Z"),
        latestAreas: [{ codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
      });
      // 7702가 더 최근에 넣었지만 이름이 똑같은 7701이 먼저다.
      expect((await reader.search(nameQuery("가나식품"))).map((firm) => firm.supplierPartyId)).toEqual([MINE, RIVAL]);
      expect((await reader.search(nameQuery("식품%"))).map((firm) => firm.supplierPartyId)).toEqual([RIVAL]);
      // 옛 이름은 최근 이름이 아니라 찾지 않는다.
      expect(await reader.search(nameQuery("옛상호"))).toEqual([]);
      // 최근 이름을 찾아 거슬러 오르는 한계 뒤에 넣은 명단이 없으면 이름으로는 찾지 않는다.
      expect(await reader.search(nameQuery("가나", "2026-10-01T00:00:00Z"))).toEqual([]);
    });
  }, 240_000);

  test("사업자번호 앞부분으로 찾고 번호가 똑같은 업체를 먼저, 그다음 최근에 넣은 업체를 내며 넣은 적 없는 업체는 뒤다", async () => {
    await operatorFirmDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleOperatorFirmReader(drizzle({ client: api }));
      const byNumber = (digits: string) => reader.search({ ...nameQuery("가나"), term: { kind: "business-number", digits } });
      expect((await byNumber("9000000")).map((firm) => firm.supplierPartyId)).toEqual([MINE, UNSEEN]);
      // 명단에 오른 적 없는 업체는 개찰 시각과 지역이 null이다.
      expect(await byNumber(conflictedBusinessNumber)).toEqual([{
        supplierPartyId: UNSEEN, supplierLabel: null, businessNumber: conflictedBusinessNumber, lastOpenedAt: null, latestAreas: null,
      }]);
    });
  }, 240_000);
});

describe("운영자 최근 본 업체 PostgreSQL 저장", () => {
  test("API 역할로 고를 때마다 시각을 바꾸고 최근 순으로 읽으며 남길 수를 넘으면 오래 안 본 업체를 지운다", async () => {
    await operatorFirmDatabase.withDatabase(async ({ api }) => {
      const operator = await new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase)
        .initializeAccount({ subject: "operator-251", workspaceName: "운영" });
      const store = new DrizzleOperatorRecentFirmStore(drizzle({ client: api }) as unknown as OperatorRecentFirmDatabase);
      const at = (minute: number) => Temporal.Instant.from(`2026-12-05T03:${String(minute).padStart(2, "0")}:00Z`);
      const principalId = operator.principalId;

      expect(await store.record({ principalId, supplierPartyId: MINE, viewedAt: at(1), keep: 2 })).toBe("recorded");
      expect(await store.record({ principalId, supplierPartyId: RIVAL, viewedAt: at(2), keep: 2 })).toBe("recorded");
      // 다시 고르면 줄이 늘지 않고 시각만 바뀌어 맨 앞으로 온다.
      expect(await store.record({ principalId, supplierPartyId: MINE, viewedAt: at(3), keep: 2 })).toBe("recorded");
      expect(await store.list(principalId, 10)).toEqual([
        { supplierPartyId: MINE, supplierLabel: "가나식품", businessNumber: myBusinessNumber, viewedAt: at(3) },
        { supplierPartyId: RIVAL, supplierLabel: "가나식품%상회", businessNumber: null, viewedAt: at(2) },
      ]);
      // 셋째 업체를 고르면 가장 오래 안 본 7702가 빠진다.
      expect(await store.record({ principalId, supplierPartyId: UNSEEN, viewedAt: at(4), keep: 2 })).toBe("recorded");
      expect((await store.list(principalId, 10)).map((firm) => firm.supplierPartyId)).toEqual([UNSEEN, MINE]);
      // 없는 업체는 아무것도 쓰지 않는다.
      expect(await store.record({ principalId, supplierPartyId: 999_999n, viewedAt: at(5), keep: 2 })).toBe("firm-not-found");
      expect((await store.list(principalId, 10)).map((firm) => firm.supplierPartyId)).toEqual([UNSEEN, MINE]);
    });
  }, 240_000);
});
