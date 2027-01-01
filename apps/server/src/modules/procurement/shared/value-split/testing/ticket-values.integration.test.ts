// docker PostgreSQL이 필요한 통합 테스트다. 메모리 저장소로는 볼 수 없는 것 — 배포되는 api 권한, 여러 고객이 동시에 연 요청의 잠금과 유일 제약, SQL이 가르는 K2
// 상태, 화면 장부의 왕복, 조회 횟수 — 만 본다. 차례와 값의 규칙은 순수 시험이 본다.
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import type { TestSql } from "../../../../../../fixtures/disposable-database.fixture";
import { baseAmountOf, databaseGate, LIST_COMPUTED_AT, NOTICE_IDS, revisionOf, rewrite, TEN_SHOPS, ticketDatabase } from "../../../../../../fixtures/ticket-database.fixture";
import { TICKET_NOW, ticketInput, ticketRow, type TicketShop } from "../../../../../../fixtures/ticket-values.fixture";
import { createUnitOfWork, type TransactionDriver } from "../../../../../platform/database/unit-of-work";
import { DrizzleRegisteredBusinessReader } from "../../../../account/infrastructure/drizzle/drizzle-registered-business-reader";
import type { AuctionRecord } from "../../../application/auction-reader";
import { ruleDisplayEntry } from "../../../application/bid-display-ledger";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../../application/decide-business-value";
import { DecideBeforeOpeningValues } from "../../../auction-detail/application/before-opening-values";
import { DrizzleBeforeOpeningFactReader } from "../../../auction-detail/infrastructure/drizzle/drizzle-before-opening-fact-reader";
import { DrizzleBidDisplayLedger, type BidDisplayLedgerDatabase } from "../../../infrastructure/drizzle/drizzle-bid-display-ledger";
import type { DecideAccountValuesInput } from "../application/account-value-request";
import { ReceivedValues } from "../application/received-values";
import { DrizzleTicketStore } from "../infrastructure/drizzle/drizzle-ticket-store";

const { withDatabase, expectOwnedContainersCleanedUp } = ticketDatabase;
const rowsOf = (ids: readonly bigint[]) => ids.map((id) => ticketRow(id, baseAmountOf(id)));
const [GANA, NARAE, DAON] = TEN_SHOPS as readonly TicketShop[] as [TicketShop, TicketShop, TicketShop];
const amountOf = (value: BusinessValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;

/** 사업장마다, 공고마다 보인 금액이다. 읽지 못해 닫힌 값이 있으면 시험이 실패한다. */
async function read(api: TestSql, input: DecideAccountValuesInput) {
  const { gate, statements, failures } = databaseGate(api);
  const values = await gate.decide(input);
  expect(failures).toEqual([]);
  return {
    values,
    statements: statements.count,
    amounts: input.rows.map((row) => input.valued.businesses.map((business) => amountOf(values.of(row.auction.auctionAttemptId, business.registeredBusinessId)))),
  };
}

const list = (shops: readonly TicketShop[], ids: readonly bigint[]) => ticketInput(shops, rowsOf(ids));
/** 자료의 사업장을 다른 계정이 등록한 것으로 바꾼다. 등록한 시각과 투찰은 그대로라 차례도 그대로다. */
async function giveTo(owner: TestSql, shops: readonly TicketShop[], workspaceId: bigint): Promise<readonly TicketShop[]> {
  await rewrite(owner, `update app.registered_business set workspace_id = ${workspaceId} where registered_business_id in (${shops.map((shop) => shop.id).join(",")})`);
  return shops.map((shop) => ({ ...shop, workspaceId }));
}
const storedTickets = (owner: TestSql) => owner.unsafe(`
  select auction_attempt_id::int as auction, base_amount::text as base, business_number as number, assignment_sequence as sequence,
         multiple_ten_thousandths as cell, reason, workspace_id::int as workspace
    from app.value_split_assignment order by auction_attempt_id, base_amount, assignment_sequence`);
/** 추가 전용 표라 소유자도 고치지 못한다. 처음부터 다시 정할 때만 비운다. */
const forget = (owner: TestSql) => rewrite(owner, "delete from app.value_split_assignment");

describe("번호표 PostgreSQL 경계", () => {
  test("목록·상세·확장·다른 계정이 동시에 처음 읽어도 번호가 겹치거나 비지 않고, 혼자 읽을 때와 같은 번호다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const ids = NOTICE_IDS.slice(0, 6);
      const alone = await read(api, list(TEN_SHOPS, ids));
      const expected = await storedTickets(owner);
      expect(expected).toHaveLength(60);
      for (const row of alone.amounts) expect(new Set(row).size).toBe(10);
      await forget(owner);

      // 다른 계정이 뒤에 같은 번호 둘을 등록했다. 원래 묶음의 값은 그대로이고 그 계정도 같은 값을 본다.
      await owner`insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
        values (2, ${NARAE.number}, '2026-11-01T00:00:00Z', 1), (2, ${GANA.number}, '2026-11-02T00:00:00Z', 1)`;
      const neighbour = [NARAE, GANA].map((shop, index) => ({ ...shop, id: BigInt(1001 + index), workspaceId: 2n }));
      const [first, second, third, ...opened] = await Promise.all([
        read(api, list(TEN_SHOPS, ids)),
        read(api, list(neighbour, [...ids].reverse())),
        read(api, list(TEN_SHOPS.slice(4), ids.slice(2))),
        ...TEN_SHOPS.map((shop, index) => read(api, ticketInput(TEN_SHOPS, rowsOf([ids[index % ids.length]!]), { purpose: { kind: "open", businessIds: [shop.id] } }))),
      ]);
      expect(opened).toHaveLength(10);
      expect(await storedTickets(owner)).toEqual(expected);
      expect(first!.amounts).toEqual(alone.amounts);
      expect(second!.amounts).toEqual([...alone.amounts].reverse().map((row) => [row[1]!, row[0]!]));
      expect(third!.amounts).toEqual(alone.amounts.slice(2).map((row) => row.slice(4)));
      expect(expected.every((ticket) => ticket.workspace === 1)).toBe(true);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("같은 지역의 고객 셋이 여러 공고를 다른 순서로 동시에 처음 열어도 금액이 모두 다르고, 한 고객이 모두 열었을 때와 같은 번호다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const ids = NOTICE_IDS.slice(0, 12);
      const alone = await read(api, list(TEN_SHOPS, ids));
      const expected = (await storedTickets(owner)).map(({ workspace, ...ticket }) => ticket);
      await forget(owner);

      const customers = [TEN_SHOPS.slice(0, 4), await giveTo(owner, TEN_SHOPS.slice(4, 7), 2n), await giveTo(owner, TEN_SHOPS.slice(7), 3n)];
      const orders = [ids, [...ids].reverse(), [...ids.slice(5), ...ids.slice(0, 5)]];
      const answers = await Promise.all(customers.flatMap((shops, customer) => [
        read(api, list(shops, orders[customer]!)),
        // 같은 고객이 한 공고만 여는 요청도 겹친다. 잠금을 얻는 순서가 공고 번호가 아니면 여기서 서로 기다리다 죽는다.
        ...orders[customer]!.slice(0, 3).map((id) => read(api, ticketInput(shops, rowsOf([id]), { purpose: { kind: "open", businessIds: [shops[0]!.id] } }))),
      ]));
      const lists = answers.filter((_answer, index) => index % 4 === 0);
      for (const [index, id] of ids.entries()) {
        const row = customers.flatMap((_shops, customer) => lists[customer]!.amounts[orders[customer]!.indexOf(id)]!);
        expect(new Set(row).size).toBe(10);
        expect(row).toEqual(alone.amounts[index]!);
      }
      const stored = await storedTickets(owner);
      expect(stored.map(({ workspace, ...ticket }) => ticket)).toEqual(expected);
      expect(new Set(stored.map((ticket) => ticket.workspace))).toEqual(new Set([1, 2, 3]));
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("공고 하나에서 두 번호가 같은 금액이나 같은 순번을 받는 줄은 계정이 달라도 DB가 거절하고, 앞 버전의 줄은 막지 않는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      await read(api, list(TEN_SHOPS.slice(0, 1), NOTICE_IDS.slice(0, 1)));
      const copyOf = (number: string, { business = 2001, amount, sequence, version }: { business?: number; amount: string; sequence: string; version: string }) => rewrite(owner, `
        insert into app.value_split_assignment (workspace_id, registered_business_id, business_number, auction_attempt_id, base_amount, assignment_sequence,
            ordering_bid_count, floor_rate, multiple_ten_thousandths, amount, reason, method, method_version, rule_version, assigned_at)
          select 2, ${business}, '${number}', auction_attempt_id, base_amount, ${sequence}, 0, floor_rate, multiple_ten_thousandths, ${amount}, reason, method,
                 method_version, ${version}, assigned_at
            from app.value_split_assignment where assignment_sequence = 1 and workspace_id = 1`);
      expect((await storedTickets(owner))).toHaveLength(10);
      // bun의 `expect(promise).rejects`는 DB를 타는 실패에서 끝나지 않을 때가 있어 오류를 직접 받아 본다.
      const refusalOf = (line: Parameters<typeof copyOf>[1]) => copyOf("9199999991", line).then(() => "저장됨", String);
      expect(await refusalOf({ amount: "amount", sequence: "99", version: "rule_version" })).toContain("value_split_assignment_notice_amount_key");
      expect(await refusalOf({ amount: "amount + 1000000", sequence: "1", version: "rule_version" })).toContain("value_split_assignment_notice_sequence_key");
      await copyOf("9199999991", { amount: "amount", sequence: "1", version: "'split-2'" });
      await copyOf("9199999992", { business: 2002, amount: "amount + 1000000", sequence: "99", version: "rule_version" });
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("조회 수는 공고 수와 사업장 수에 따라 늘지 않고, 다시 읽을 때는 저장한 번호만 읽는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const counts: number[][] = [];
      const neighbours = await giveTo(owner, TEN_SHOPS.slice(5), 2n);
      for (const [shops, ids] of [[TEN_SHOPS.slice(0, 1), NOTICE_IDS.slice(0, 1)], [TEN_SHOPS.slice(0, 5), NOTICE_IDS], [neighbours, NOTICE_IDS]] as const) {
        await forget(owner);
        const first = await read(api, list(shops, ids));
        const again = await read(api, list(shops, ids));
        expect(again.amounts).toEqual(first.amounts);
        counts.push([first.statements, again.statements]);
      }
      // 처음: 공고와 계정·번호·받은 값 + 목록·지난 투찰 + 잠금·받은 값 다시 읽기·저장. 다시: 앞의 셋.
      expect(counts).toEqual([[8, 3], [8, 3], [8, 3]]);
      expect(await storedTickets(owner)).toHaveLength(400);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("K2의 네 상태와 바뀐 입력을 SQL이 가르고, 계산 시각은 줄을 옮긴 build가 아니라 계산한 build의 것이다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const three = [GANA, NARAE, DAON];
      const [normal, missing, changed, bare, kept, undated] = NOTICE_IDS as readonly bigint[] as [bigint, bigint, bigint, bigint, bigint, bigint];
      await rewrite(owner, `
        -- 이 지역에 등록된 번호가 모두 번호표를 나눠 받으므로, 세 곳만 남긴다.
        update app.registered_business set revoked_at = now(), revoked_by_principal_id = 1 where registered_business_id > 23;
        -- 보기유통은 기록이 모자라다. 예시축산은 계산한 적이 없다.
        update mart.learned_pick_value_firm set outcome = 'below-memory-minimum' where supplier_party_id = ${DAON.firm};
        delete from mart.learned_pick_value_firm where supplier_party_id = ${NARAE.firm};
        delete from mart.learned_pick_value where supplier_party_id in (${NARAE.firm}, ${DAON.firm});
        -- 새 공고, 품목이 정정된 공고, 목록을 모르는 앞 버전 값 작업이 쓴 줄이다.
        delete from mart.learned_pick_value where auction_attempt_id = ${missing};
        insert into core.auction_revision (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, source_status, title,
            announced_at, deadline_at, opened_at, base_amount, floor_rate, currency, lineage_observed, posted_at) overriding system value
          select 5000 + auction_attempt_id, auction_attempt_id, 5000 + auction_attempt_id, 5000 + auction_attempt_id, repeat('f', 64), source_status, title,
                 announced_at, deadline_at, opened_at, base_amount, floor_rate, currency, lineage_observed, posted_at
            from core.auction_revision where auction_revision_id = ${revisionOf(changed)};
        insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) values (${5000n + changed}, 411, 'eligibility_area');
        update mart.learned_pick_value set ticket_multiples = null, computed_in_build_id = null where auction_attempt_id = ${bare}`);

      const { values } = await read(api, list(three, [normal, missing, changed, bare]));
      const kindsOf = (id: bigint) => three.map((shop) => values.of(id, shop.id).kind);
      expect([normal, missing, changed, bare].map(kindsOf)).toEqual([
        ["value", "not-computed", "value"],
        ["not-computed", "not-computed", "not-computed"],
        ["not-computed", "not-computed", "not-computed"],
        ["not-computed", "not-computed", "not-computed"],
      ]);
      const tickets = await owner.unsafe(`
        select business_number as number, reason, method, method_version as version, basis_period as period, basis_count as rounds, ordering_bid_count as bids,
               basis_supplier_party_id::int as basis, to_char(basis_observed_through at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as computed_at
          from app.value_split_assignment order by assignment_sequence`);
      const basis = { method: "learned", period: "2025-06~2026-10", rounds: 300, basis: Number(GANA.firm), computed_at: LIST_COMPUTED_AT };
      expect(tickets).toEqual<object[]>([
        { number: GANA.number, reason: "own", version: "0123456789ab", bids: 59, ...basis },
        { number: DAON.number, reason: "next", version: "0123456789ab+split-3", bids: 57, ...basis },
      ]);

      // 예시축산의 계산이 끝나면 앞 번호를 두고 다음 번호를 받는다.
      await rewrite(owner, `insert into mart.learned_pick_value_firm (build_id, supplier_party_id, outcome) values (903, ${NARAE.firm}, 'below-memory-minimum')`);
      expect((await read(api, list(three, [normal]))).amounts[0]![1]).toMatch(/^\d+\.00$/u);
      expect((await storedTickets(owner)).map((ticket) => [ticket.number, ticket.sequence])).toEqual([[GANA.number, 1], [DAON.number, 2], [NARAE.number, 3]]);

      // 새 달이 되어 예시푸드의 기록도 모자라게 됐다. 앞서 만든 목록은 그대로 쓰고, 다시 계산할 수 없는 공고는 기다리지 않고 전국 규칙을 받는다.
      await rewrite(owner, `update mart.learned_pick_value_firm set outcome = 'below-memory-minimum' where supplier_party_id = ${GANA.firm}`);
      await read(api, list(three, [kept, changed]));
      const first = await owner.unsafe(`
        select auction_attempt_id::int as auction, method, reason, basis_supplier_party_id::int as basis
          from app.value_split_assignment where auction_attempt_id in (${kept}, ${changed}) and assignment_sequence = 1 order by auction_attempt_id`);
      expect(first).toEqual<object[]>([
        { auction: Number(changed), method: "national-rule", reason: "own", basis: null },
        { auction: Number(kept), method: "learned", reason: "own", basis: Number(GANA.firm) },
      ]);

      // 개찰 시각이 없는 공고는 값 작업이 계산하지 않는다. 오지 않을 목록을 기다리지 않고 전국 규칙을 받는다.
      await rewrite(owner, `
        update mart.learned_pick_value_firm set outcome = 'computed';
        delete from mart.learned_pick_value where auction_attempt_id = ${undated};
        update core.auction_revision set opened_at = null where auction_attempt_id = ${undated}`);
      const withoutDate = (await read(api, list(three, [undated]))).values;
      for (const shop of three) expect(withoutDate.of(undated, shop.id)).toMatchObject({ kind: "value", method: "national-rule" });
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("정정되거나 다른 고객이 늦게 들어와도 앞 번호가 남고, 번호를 주기 전에 본 사업장만 본 값을 마감까지 보인다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const [notice, shownNotice] = [NOTICE_IDS[0]!, NOTICE_IDS[1]!];
      const three = [GANA, NARAE, DAON];
      await rewrite(owner, "update app.registered_business set revoked_at = now(), revoked_by_principal_id = 1 where registered_business_id > 23");
      const before = await read(api, list(three, [notice]));

      // 기초금액이 정정되면 이미 받은 배수로 금액만 다시 만든다. 값 작업이 새 목록을 만들 때까지 기다리지 않는다.
      await rewrite(owner, `update core.auction_revision set base_amount = 8000000 where auction_attempt_id = ${notice}`);
      const corrected = await read(api, ticketInput(three, [ticketRow(notice, "8000000")]));
      expect(corrected.amounts).not.toEqual(before.amounts);
      const slots = (await storedTickets(owner)).map((ticket) => [ticket.base, ticket.number, ticket.sequence, ticket.cell, ticket.reason]);
      expect(slots.slice(3).map(([, ...slot]) => slot.slice(0, 3))).toEqual(slots.slice(0, 3).map(([, ...slot]) => slot.slice(0, 3)));
      expect(slots.slice(3).every(([base, , , , reason]) => base === "8000000.00" && reason === "carried")).toBe(true);

      // 같은 지역의 다른 고객이 늦게 들어왔다. 다음 번호를 받고, 먼저 받은 고객의 금액은 그대로다.
      const late: TicketShop = { ...TEN_SHOPS[3]!, id: 1001n, workspaceId: 3n };
      await owner`insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
        values (3, ${late.number}, '2026-12-05T00:00:00Z', 1)`;
      const joined = await read(api, ticketInput([late], [ticketRow(notice, "8000000")]));
      expect((await storedTickets(owner)).slice(6)).toMatchObject([{ number: late.number, sequence: 4, reason: "next", workspace: 3 }]);
      expect(corrected.amounts[0]).not.toContain(joined.amounts[0]![0]);
      expect((await read(api, ticketInput(three, [ticketRow(notice, "8000000")]))).amounts).toEqual(corrected.amounts);

      // 번호를 주기 전에 다른 계정에서 본 V6 값이다. 그 번호만 마지막에 본 값을 그대로 보고, 나머지는 고객이 본 값을 모두 비켜 번호를 받는다.
      await rewrite(owner, `
        insert into app.workspace (workspace_id, name, kind) overriding system value values (4, '이용권이 끝난 계정', 'customer'), (5, '점검 계정', 'probe');
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        values (4, '2026-09-01T00:00:00Z', '2026-12-05T00:00:00Z', 'pilot', 1, '2026-09-01T00:00:00Z'),
               (5, '2026-09-01T00:00:00Z', '2027-06-01T00:00:00Z', 'pilot', 1, '2026-09-01T00:00:00Z')`);
      await owner`insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
        values (2, ${GANA.number}, '2026-11-01T00:00:00Z', 1)`;
      await owner`insert into app.bid_display_record (workspace_id, auction_attempt_id, supplier_party_id, method, method_version, floor_rate,
          first_base_relative_rate, single_base_relative_rate, basis_period, basis_count, first_served_at, last_served_at)
        values (2, ${shownNotice}, ${GANA.firm}, 'market-pick', '2026-11-20', 90, 89.5140, 89.5140, '2026-08~2026-10', 90, '2026-12-04T05:00:00Z', '2026-12-04T05:00:00Z'),
               (2, ${shownNotice}, ${GANA.firm}, 'segment-pick', '2026-12-01', 90, 89.8200, 89.8200, '2026-09~2026-11', 90, '2026-12-05T05:00:00Z', '2026-12-05T05:00:00Z'),
               -- 등록을 뺀 사업장이 본 값이다. 예시축산의 K2와 같은 금액이다.
               (3, ${shownNotice}, ${TEN_SHOPS[9]!.firm}, 'learned', '0123456789ab', 90, 89.2800, null, '2025-06~2026-10', 300, '2026-12-05T06:00:00Z', '2026-12-05T06:00:00Z'),
               -- 지금은 이용권도 자리도 없는 고객이 본 값이다. 예시축산 K2의 둘째 금액이다.
               (4, ${shownNotice}, ${TEN_SHOPS[8]!.firm}, 'learned', '0123456789ab', 90, 89.3970, null, '2025-06~2026-10', 300, '2026-12-04T04:30:00Z', '2026-12-04T04:30:00Z'),
               -- 점검 계정이 본 값은 고객의 금액이 아니라 비키지 않는다. 넷째 금액이다.
               (5, ${shownNotice}, ${TEN_SHOPS[8]!.firm}, 'learned', '0123456789ab', 90, 89.6310, null, '2025-06~2026-10', 300, '2026-12-04T04:30:00Z', '2026-12-04T04:30:00Z')`;
      const row = rowsOf([shownNotice])[0]!;
      const { values } = await read(api, ticketInput(three, [row]));
      expect(values.of(shownNotice, GANA.id)).toMatchObject({ method: "segment-pick", position: { baseRelativeRate: "89.8200" }, source: { kind: "unassigned" } });
      const others = [NARAE, DAON].map((shop) => values.of(shownNotice, shop.id));
      for (const value of others) expect(value).toMatchObject({ method: "learned", source: { kind: "assigned" } });
      expect(new Set([GANA, NARAE, DAON].map((shop) => amountOf(values.of(shownNotice, shop.id)))).size).toBe(3);
      // 다시 보여도 장부 줄은 늘지 않는다.
      const ledger = new DrizzleBidDisplayLedger(drizzle({ client: api }) as unknown as BidDisplayLedgerDatabase);
      await ledger.record({ workspaceId: 2n, servedAt: TICKET_NOW, entries: businessValueLedgerEntries(row.auction, null, [values.of(shownNotice, GANA.id)]) });
      expect(await owner.unsafe(`select method, served_count::int as served from app.bid_display_record order by bid_display_record_id`)).toEqual<object[]>([
        { method: "market-pick", served: 1 }, { method: "segment-pick", served: 2 }, { method: "learned", served: 1 },
        { method: "learned", served: 1 }, { method: "learned", served: 1 },
      ]);
      expect((await storedTickets(owner)).filter((ticket) => ticket.auction === Number(shownNotice)).map((ticket) => [ticket.number, ticket.sequence, ticket.cell]))
        .toEqual([[NARAE.number, 1, 9959], [DAON.number, 2, 9972], [late.number, 3, 9985]]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("번호를 주기 전에 같은 금액을 본 사업장이 둘이면 둘 다 그 금액을 계속 보고, 번호를 받는 사업장만 비켜 간다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const notice = NOTICE_IDS[1]!;
      const three = [GANA, NARAE, DAON];
      await rewrite(owner, "update app.registered_business set revoked_at = now(), revoked_by_principal_id = 1 where registered_business_id > 23");
      await owner`insert into app.bid_display_record (workspace_id, auction_attempt_id, supplier_party_id, method, method_version, floor_rate,
          first_base_relative_rate, single_base_relative_rate, basis_period, basis_count, first_served_at, last_served_at)
        select 1, ${notice}, firm, 'segment-pick', '2026-12-01', 90, 89.2800, 89.2800, '2026-09~2026-11', 90, '2026-12-05T05:00:00Z', '2026-12-05T05:00:00Z'
          from unnest(array[${GANA.firm}::bigint, ${NARAE.firm}::bigint]) firm`;
      const first = await read(api, list(three, [notice]));
      const again = await read(api, list(three, [notice]));
      expect(again.amounts).toEqual(first.amounts);
      for (const shop of [GANA, NARAE]) expect(first.values.of(notice, shop.id)).toMatchObject({ method: "segment-pick", position: { baseRelativeRate: "89.2800" } });
      expect(first.amounts[0]![0]).toBe(first.amounts[0]![1]!);
      expect(first.amounts[0]![2]).not.toBe(first.amounts[0]![0]!);
      // 본 값을 유지하는 사업장에는 번호 줄을 쓰지 않는다. 공고마다 금액이 하나뿐이어야 하는 색인에 두 줄이 부딪치지 않는다.
      expect((await storedTickets(owner)).map((ticket) => ticket.number)).toEqual([DAON.number]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("업체로 이어지지 않은 사업장이 받은 번호도 화면 장부에 남아 명단이 나온 뒤에 보이고, 같은 번호를 등록했어도 보지 않은 계정에는 보이지 않는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const notice = NOTICE_IDS[0]!;
      const unlinked: TicketShop = { ...NARAE, firm: null };
      await rewrite(owner, `
        update app.registered_business set revoked_at = now(), revoked_by_principal_id = 1 where registered_business_id > 22;
        delete from core.supplier_party where supplier_party_id = ${NARAE.firm}`);
      await owner`insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
        values (2, ${NARAE.number}, '2026-12-05T00:00:00Z', 1)`;
      const row = rowsOf([notice])[0]!;
      const { values } = await read(api, ticketInput([GANA, unlinked], [row]));
      const received = values.of(notice, unlinked.id);
      expect(received).toMatchObject({ kind: "value", method: "learned", source: { kind: "assigned" } });

      const database = drizzle({ client: api });
      const ledger = new DrizzleBidDisplayLedger(database as unknown as BidDisplayLedgerDatabase);
      await ledger.record({ workspaceId: 1n, servedAt: TICKET_NOW, entries: businessValueLedgerEntries(row.auction, null, [GANA.id, unlinked.id].map((id) => values.of(notice, id))) });
      const snapshot = createUnitOfWork(database as unknown as TransactionDriver);
      const unused = async () => { throw new Error("본 값이 장부에 있으면 다시 고르지 않는다"); };
      const beforeOpening = new DecideBeforeOpeningValues(
        { listOpen: unused } as unknown as ConstructorParameters<typeof DecideBeforeOpeningValues>[0], { compute: unused },
        new DrizzleBeforeOpeningFactReader(database), ledger,
        new ReceivedValues({ snapshot, businesses: new DrizzleRegisteredBusinessReader(), tickets: new DrizzleTicketStore() }),
      );
      const auction = { auctionId: notice, baseAmount: row.auction.baseAmount, deadlineAt: Temporal.Instant.from("2026-12-10T01:00:00Z") } as unknown as AuctionRecord;
      const servedTo = async (workspaceId: bigint, businesses: readonly { readonly registeredBusinessId: bigint; readonly supplierPartyId: bigint | null }[]) =>
        [...await beforeOpening.servedBeforeClose({ workspaceId, auction, businesses })].map(([id, line]) => [id, String(line.baseRelativeRate)]);
      const rateIn = (value: BusinessValueRecord) => value.kind === "value" ? String(value.position.baseRelativeRate) : value.kind;
      expect(await servedTo(1n, [GANA, unlinked].map((shop) => ({ registeredBusinessId: shop.id, supplierPartyId: shop.firm }))))
        .toEqual([[GANA.id, rateIn(values.of(notice, GANA.id))], [unlinked.id, rateIn(received)]]);
      expect(await servedTo(2n, [{ registeredBusinessId: 1001n, supplierPartyId: null }])).toEqual([]);
      // 첫 투찰이 명단에 실려 업체로 이어진 뒤에도 본 값이다.
      expect(await servedTo(1n, [{ registeredBusinessId: unlinked.id, supplierPartyId: NARAE.firm }])).toEqual([[unlinked.id, rateIn(received)]]);

      // 마감 뒤에 상세를 열어 남은 전국 규칙 줄은 마감 전에 본 값이 아니다.
      await ledger.record({ workspaceId: 1n, servedAt: auction.deadlineAt!, entries: [ruleDisplayEntry(notice, row.auction.floorRate!, row.rule!)!] });
      expect(await owner`select count(*)::int as lines from app.bid_display_record where workspace_id = 1`).toMatchObject([{ lines: 3 }]);
      const seen = (workspaceId: bigint) => snapshot.run((transaction) => new DrizzleTicketStore().readSeenLines(transaction, { workspaceId, auctionAttemptIds: [notice] }));
      expect((await seen(1n)).map((line) => [line.supplierPartyId, line.method, String(line.baseRelativeRate)]).sort()).toEqual([
        [GANA.firm, "learned", rateIn(values.of(notice, GANA.id))], [null, "learned", rateIn(received)],
      ].sort());
      expect(await seen(2n)).toEqual([]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
