// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 학습 맞춤 모형·값 build(#254 표)를 얹는다.
// 여기서만 확인되는 것은 SQL과 권한이다 — 값 줄이 쓴 개정본과 관측 번호 순 최신 개정본의 입력 열 비교, 활성 값 build만 읽기,
// 개찰 달 모형 유무, API 역할의 값 읽기·스위치 쓰기, 그리고 화면 장부의 `learned` 줄.
import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { AdministerLearnedPickSwitch } from "../modules/procurement/application/administer-learned-pick-switch";
import type { LearnedPickModelRecord } from "../modules/procurement/application/learned-pick-reader";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { learnedPickVersion } from "../modules/procurement/domain/learned-pick-table";
import {
  DrizzleBidDisplayLedger,
  type BidDisplayLedgerDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-bid-display-ledger";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleLearnedPickSwitchStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-switch-store";
import { EffectRunner } from "../platform/effect/effect-runner";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

const RIVAL = 7702n;
const KIMHAE = 4901n;
const MODEL_BUILD = 701n;
const OLD_VALUE_BUILD = 711n;
const VALUE_BUILD = 712n;
// 시드 가중치 바이트 'npz'의 sha256이다. 장부 판은 연구 동결본이든 운영 학습본이든 저장된 weights의 sha256 앞 12자리다 — 연구 동결
// 파일의 sha(`research_freeze_sha256`)는 일부러 다른 값으로 둬 판이 그쪽을 쓰지 않는지 함께 가른다.
const modelSha256 = "207040fa141238a4f7268fe56968eb205c799bd18b71ff34169713e15f1a00c2";
const researchFreezeSha256 = "5".repeat(64);
const sha = (character: string) => character.repeat(64);

/**
 * 8102·8108에 더 새로운 관측의 개정본을 더한다. 8102는 기초금액이, 8108은 참가제한지역 코드 집합이 바뀐다. 8101은 픽스처에 이미
 * 개정본이 둘(9101→9111)이고 입력 열이 같다 — 두 개정본에 같은 지역 코드를 달아 코드 집합 비교도 같다고 보는지 함께 가른다.
 */
const revisionSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${KIMHAE}, 4900, '15653');
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
  overriding system value
  values (6112, '00000000-0000-0000-0000-000000000040', 1401, 'eat', '/bid-detail', '{}', '2026-09-06T06:00:00Z', 200, '${sha("c")}'),
    (6118, '00000000-0000-0000-0000-000000000040', 1401, 'eat', '/bid-detail', '{}', '2026-09-12T06:00:00Z', 200, '${sha("c")}');
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  values (5112, 6112, 'auction.v2', 'external-8102', '{}', 'eat-v3', '2026-09-06T06:01:00Z'),
    (5118, 6118, 'auction.v2', 'external-8108', '{}', 'eat-v3', '2026-09-12T06:01:00Z');
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id,
     content_sha256, display_bid_no, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size,
     lineage_observed)
  overriding system value
  values (9112, 8102, 5112, 6112, '${sha("7")}', null, 'CLOSED', '농산물 구매',
      '2026-09-02T00:00:00Z', null, '2026-09-06T05:00:00Z', 1100000.00, 990000.00, 'KRW', 2, 2, true),
    (9118, 8108, 5118, 6118, '${sha("8")}', null, 'CLOSED', '내 행 관측 어긋난 공고',
      '2026-09-08T00:00:00Z', null, '2026-09-12T05:00:00Z', 500000.00, null, 'KRW', 2, 2, true);
  insert into core.auction_organization (auction_revision_id, organization_id, role)
  values (9112, 41, 'purchaser'), (9118, 41, 'purchaser');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9101, ${KIMHAE}, 'eligibility_area'), (9111, ${KIMHAE}, 'eligibility_area'), (9118, ${KIMHAE}, 'eligibility_area');
`;

/** 2026-09 개찰 달 모형 하나와 값 build 둘이다. 옛 값 build(711)가 먼저 활성이고 712는 아직 쓰는 중이다. */
const learnedSeed = `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
  overriding system value
  values (${MODEL_BUILD}, 'learned_pick_model', '00000000-0000-0000-0000-000000000401', 'learned-pick-1', '${"e".repeat(40)}',
      'building', '2026-09-04T00:00:00Z', '2026-09-04T00:00:00Z'),
    (${OLD_VALUE_BUILD}, 'learned_pick_value', '00000000-0000-0000-0000-000000000401', 'learned-pick-1', '${"e".repeat(40)}',
      'building', '2026-09-04T00:00:00Z', '2026-09-04T00:00:00Z'),
    (${VALUE_BUILD}, 'learned_pick_value', '00000000-0000-0000-0000-000000000402', 'learned-pick-1', '${"e".repeat(40)}',
      'building', '2026-09-07T00:00:00Z', '2026-09-07T00:00:00Z');
  insert into mart.learned_pick_model
    (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by,
     research_freeze_sha256, research_code_hash,
     train_from_month_kst, train_to_month_kst, validation_month_kst, validation_b0_ratio,
     lambda_value, chosen_step, train_unit_count, past_round_count,
     memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
  values (${MODEL_BUILD}, '2026-09-01', '\\x6e707a'::bytea, 'npz-v1', '${modelSha256}', 'research-freeze',
      '${researchFreezeSha256}', 'c31b5654dfefd367', '2023-08-01', '2026-07-01', '2026-08-01', 1.047613,
      1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
  insert into mart.learned_pick_value
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
     multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
  values (${OLD_VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8101, 9101, 9900, 0.5, 300, ${MODEL_BUILD}),
    (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8101, 9101, 9956, 0.53, 412, ${MODEL_BUILD}),
    (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8102, 9102, 9818, 0.5, 118, ${MODEL_BUILD}),
    (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8108, 9108, 9900, 0.5, 200, ${MODEL_BUILD}),
    (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8109, 9109, 10040, 0.5, 70, ${MODEL_BUILD});
  update mart.build set status = 'verified', computed_at = '2026-09-04T01:00:00Z', row_count = 1
   where build_id in (${MODEL_BUILD}, ${OLD_VALUE_BUILD});
  update mart.build set status = 'active', activated_at = '2026-09-04T01:00:00Z'
   where build_id in (${MODEL_BUILD}, ${OLD_VALUE_BUILD});
`;

/** 새 값 build로 갈아 끼운다. 활성은 mart 이름마다 하나라 옛 build를 먼저 대체한다. */
async function activateNewValueBuild(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    update mart.build set status = 'verified', computed_at = '2026-09-07T01:00:00Z', row_count = 4 where build_id = ${VALUE_BUILD};
    update mart.build set status = 'superseded', superseded_at = '2026-09-07T01:00:00Z' where build_id = ${OLD_VALUE_BUILD};
    update mart.build set status = 'active', activated_at = '2026-09-07T01:00:00Z' where build_id = ${VALUE_BUILD};
  `);
}

/** 드라이버 오류가 몇 겹으로 감싸여 와도 PostgreSQL 원문(제약 이름)이 보이게 cause를 따라 메시지를 잇는다. */
function messagesOf(error: unknown): string {
  return error instanceof Error ? `${error.message} ${messagesOf(error.cause)}` : "";
}

const learnedDatabase = disposableDatabase({
  task: "issue257-learned-pick",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(revisionSeed);
    await owner.unsafe(learnedSeed);
  },
});

const model: LearnedPickModelRecord = {
  modelBuildId: MODEL_BUILD,
  sha256: modelSha256,
  trainedBy: "research-freeze",
  codeVersion: "learned-pick-1",
  openedMonth: kstMonth("2026-09"),
  trainingFromMonth: kstMonth("2023-08"),
  trainingThroughMonth: kstMonth("2026-07"),
  validationMonth: kstMonth("2026-08"),
  validationRatioToB0: canonicalDecimal("1.047613", 6),
};

describe("학습 맞춤 값 PostgreSQL 읽기", () => {
  test("API 역할로 활성 값 build만 읽고, 개정본만 바뀌면 값을 내며 입력 열이 바뀌면 입력 바뀜이라 한다", async () => {
    await learnedDatabase.withDatabase(async ({ api, owner }) => {
      const reader = new DrizzleLearnedPickReader(drizzle({ client: api }));

      // 새 build를 활성화하기 전에는 옛 build의 값이다.
      const before = await reader.read({ supplierPartyId: MY_SUPPLIER_PARTY_ID, auctionAttemptIds: [8101n] });
      expect(before.valueBuild?.buildId).toBe(OLD_VALUE_BUILD);
      expect(before.byAuction.get(8101n)).toMatchObject({ kind: "value", multipleTenThousandths: 9900 });

      await activateNewValueBuild(owner);
      const after = await reader.read({
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        auctionAttemptIds: [8101n, 8102n, 8103n, 8104n, 8108n, 8109n, 999_999n],
      });
      expect(after.valueBuild).toEqual({ buildId: VALUE_BUILD, computedAt: Temporal.Instant.from("2026-09-07T01:00:00Z") });
      expect(Object.fromEntries([...after.byAuction].map(([id, lookup]) => [id.toString(), lookup]))).toEqual({
        // 값이 쓴 9101과 최신 9111은 개정본 번호가 다르지만 K2 입력 열이 같다.
        "8101": { kind: "value", multipleTenThousandths: 9956, memoryRounds: 412, model },
        // 최신 9112의 기초금액이 바뀌었다.
        "8102": { kind: "auction-inputs-changed" },
        // 개찰 시각이 없어 개찰 달 모형을 정할 수 없다.
        "8103": { kind: "no-value", modelAvailable: false },
        // 값 줄이 없지만 그 공고의 개찰 달(2026-09) 모형은 있다.
        "8104": { kind: "no-value", modelAvailable: true },
        // 최신 9118에만 참가제한지역 코드가 붙었다.
        "8108": { kind: "auction-inputs-changed" },
        // 값이 쓴 개정본이 곧 최신 개정본이다. 격자 끝 배수도 그대로 읽는다.
        "8109": { kind: "value", multipleTenThousandths: 10040, memoryRounds: 70, model },
      });
      // 같은 모형을 쓴 줄은 같은 record를 가리킨다.
      const first = after.byAuction.get(8101n);
      const last = after.byAuction.get(8109n);
      expect(first?.kind === "value" && last?.kind === "value" && first.model === last.model).toBe(true);
      // 판은 저장된 weights 바이트에서 다시 센 sha256의 앞 12자리와 같다.
      const [stored] = await owner<{ version: string }[]>`
        select left(encode(sha256(weights), 'hex'), 12) as version from mart.learned_pick_model where build_id = ${MODEL_BUILD.toString()}
      `;
      expect(first?.kind === "value" ? learnedPickVersion(first.model.sha256) : null).toBe(stored!.version);

      // 다른 업체의 값은 없다. 물을 공고가 없어도 머리에 실을 값 build는 읽는다.
      expect((await reader.read({ supplierPartyId: RIVAL, auctionAttemptIds: [8101n] })).byAuction.get(8101n))
        .toEqual({ kind: "no-value", modelAvailable: true });
      expect(await reader.read({ supplierPartyId: MY_SUPPLIER_PARTY_ID, auctionAttemptIds: [] }))
        .toEqual({ valueBuild: after.valueBuild, byAuction: new Map() });
    });
  }, 240_000);
});

describe("학습 맞춤 스위치와 화면 장부 PostgreSQL 저장", () => {
  test("API 역할로 등록에 이어진 업체만 켜고 워크스페이스마다 하나만 켜며, 끈 줄을 남기고 장부에 learned 줄을 쓴다", async () => {
    await learnedDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "learned-257", workspaceName: "아버님 워크스페이스" });
      await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const store = new DrizzleLearnedPickSwitchStore();
      const at = Temporal.Instant.from("2026-12-06T01:00:00Z");
      const administer = new AdministerLearnedPickSwitch(unitOfWork, new DrizzleRegisteredBusinessReader(), store, fixedClock(at));
      const runner = new EffectRunner();
      const workspaceId = workspace.workspaceId;

      expect(await runner.run(administer.enable({ workspaceId, supplierPartyId: RIVAL, actorPrincipalId: principalId })))
        .toEqual({ kind: "rejected", rejection: { reason: "firm-not-linked" } });
      expect(await runner.run(administer.enable({ workspaceId, supplierPartyId: MY_SUPPLIER_PARTY_ID, actorPrincipalId: principalId })))
        .toEqual({
          kind: "enabled",
          switch: {
            workspaceId,
            supplierPartyId: MY_SUPPLIER_PARTY_ID,
            enabledAt: at,
            enabledByPrincipalId: principalId,
            workspaceName: "아버님 워크스페이스",
            // 픽스처 투찰에는 업체 이름 관측(`supplier_label`)이 없어 이름은 비어 있다.
            supplierLabel: null,
            businessNumber: myBusinessNumber,
            linked: true,
          },
        });
      // use case를 거치지 않은 둘째 쓰기도 표의 부분 unique가 막는다.
      const second = await unitOfWork.run((transaction) =>
        store.enable(transaction, { workspaceId, supplierPartyId: RIVAL, actorPrincipalId: principalId, at }))
        .then(() => "", messagesOf);
      expect(second).toContain("learned_pick_enablement_active_key");
      expect((await runner.run(administer.list())).switches.map((entry) => [entry.supplierPartyId, entry.linked]))
        .toEqual([[MY_SUPPLIER_PARTY_ID, true]]);

      expect(await runner.run(administer.disable({ workspaceId, actorPrincipalId: principalId })))
        .toEqual({ kind: "disabled", disabledAt: at });
      expect(await runner.run(administer.disable({ workspaceId, actorPrincipalId: principalId })))
        .toEqual({ kind: "rejected", rejection: { reason: "not-enabled" } });
      expect([...await owner`
        select supplier_party_id::text as firm, disabled_at is not null as disabled, disabled_by_principal_id::text as by
          from app.learned_pick_enablement order by learned_pick_enablement_id
      `]).toEqual([{ firm: MY_SUPPLIER_PARTY_ID.toString(), disabled: true, by: principalId.toString() }]);

      // 장부 method 체크가 `learned`를 받는다(#254 마이그레이션). 판은 저장된 weights의 sha256 앞 12자리다.
      const ledger = new DrizzleBidDisplayLedger(database as unknown as BidDisplayLedgerDatabase);
      await ledger.record({
        workspaceId,
        servedAt: at,
        entries: [{
          auctionAttemptId: 8101n,
          supplierPartyId: MY_SUPPLIER_PARTY_ID,
          method: "learned",
          methodVersion: learnedPickVersion(modelSha256),
          floorRate: bidRate(canonicalDecimal("90.000", 3)),
          baseRelativeRates: [baseRelativeBidRate(canonicalDecimal("89.6040", 4))],
          singleBaseRelativeRate: null,
          basisPeriod: "2023-08~2026-07",
          basisObservedThrough: Temporal.Instant.from("2026-09-07T01:00:00Z"),
          basisCount: 412,
        }],
      });
      expect([...await owner`
        select supplier_party_id::text as firm, method, method_version, first_base_relative_rate::text as first,
               single_base_relative_rate as single, basis_count
          from app.bid_display_record
      `]).toEqual([{
        firm: MY_SUPPLIER_PARTY_ID.toString(), method: "learned", method_version: "207040fa1412", first: "89.6040", single: null, basis_count: 412,
      }]);
    });
  }, 240_000);
});
