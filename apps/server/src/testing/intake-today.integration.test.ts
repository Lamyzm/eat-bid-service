import { describe, expect, test } from "bun:test";
import { intakeOpeningsV1ResponseSchema, intakeTodayV1ResponseSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { ReadIntakeOpenings } from "../modules/operations/application/intake-openings";
import { IntakeTodayCursorMissing, ReadIntakeToday, type IntakeTodayInput } from "../modules/operations/application/intake-today";
import {
  DrizzleIntakeTodayReader,
  type IntakeTodayDatabase,
} from "../modules/operations/infrastructure/drizzle/drizzle-intake-today-reader";
import { toIntakeOpeningsResponse } from "../modules/operations/presentation/http/intake-openings.presenter";
import { toIntakeTodayResponse } from "../modules/operations/presentation/http/intake-today.presenter";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "927-intake-today",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

// 2026-12-14(월) 10:30 KST. 그 날은 2026-12-13T15:00Z부터다.
const asOf = Temporal.Instant.from("2026-12-14T01:30:00Z");

const RUN = {
  prev: "00000000-0000-4000-8000-000000000001",
  reconcile: "00000000-0000-4000-8000-000000000002",
  open1: "00000000-0000-4000-8000-000000000003",
  open1Pair: "00000000-0000-4000-8000-000000000004",
  open2: "00000000-0000-4000-8000-000000000005",
  open3: "00000000-0000-4000-8000-000000000006",
  replay: "00000000-0000-4000-8000-000000000007",
  future: "00000000-0000-4000-8000-000000000008",
  results1: "00000000-0000-4000-8000-000000000009",
} as const;

const SIDO = { gyeongnam: 9101, busan: 9102 } as const;

async function run(
  owner: TestSql,
  id: string,
  input: { mode: string; workflow: string | null; startedAt: string; endedAt: string | null; status: "published" | "validated" },
): Promise<void> {
  await owner`
    insert into ingest.run
      (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, failure_category,
       expected_count, captured_count, published_count, excluded_count)
    values (${id}::uuid, ${input.mode}, ${input.status}, ${"a".repeat(40)}, 'eat-parser-1', ${input.workflow},
      ${input.startedAt}::timestamptz, ${input.endedAt}::timestamptz, null, 1, 1, ${input.status === "published" ? 1 : 0}, 0)`;
}

/** 회차 띠: 앞날 저녁 정기 회차, 07:00 정리, 정기 셋(마지막은 build 전), 재처리와 관측 시각 뒤 회차(둘 다 띠에 없어야 함). */
async function seedRuns(owner: TestSql): Promise<void> {
  await run(owner, RUN.prev, { mode: "poll-open", workflow: "o-prev", startedAt: "2026-12-13T10:50:00Z", endedAt: "2026-12-13T10:51:00Z", status: "published" });
  await run(owner, RUN.reconcile, { mode: "daily-reconcile", workflow: "r-1", startedAt: "2026-12-13T22:00:00Z", endedAt: "2026-12-13T23:00:00Z", status: "published" });
  await run(owner, RUN.open1, { mode: "poll-open", workflow: "o-1", startedAt: "2026-12-14T00:00:00Z", endedAt: "2026-12-14T00:05:00Z", status: "published" });
  // 같은 예약 실행이 남긴 짝 run(#391)은 회차를 하나 더 만들지 않는다.
  await run(owner, RUN.open1Pair, { mode: "poll-open", workflow: "o-1", startedAt: "2026-12-14T00:00:00Z", endedAt: null, status: "validated" });
  await run(owner, RUN.open2, { mode: "poll-open", workflow: "o-2", startedAt: "2026-12-14T01:00:00Z", endedAt: "2026-12-14T01:05:00Z", status: "published" });
  await run(owner, RUN.open3, { mode: "poll-open", workflow: "o-3", startedAt: "2026-12-14T01:20:00Z", endedAt: "2026-12-14T01:25:00Z", status: "published" });
  await run(owner, RUN.replay, { mode: "replay", workflow: "replay-1", startedAt: "2026-12-14T00:30:00Z", endedAt: "2026-12-14T00:31:00Z", status: "published" });
  await run(owner, RUN.future, { mode: "poll-open", workflow: "o-future", startedAt: "2026-12-14T01:29:00Z", endedAt: "2026-12-14T01:31:00Z", status: "published" });
  await run(owner, RUN.results1, { mode: "poll-results", workflow: "p-1", startedAt: "2026-12-14T01:00:00Z", endedAt: "2026-12-14T01:02:00Z", status: "published" });
}

type Notice = { id: number; visible: string; sido: number | null; observations?: number };

const NOTICES: readonly Notice[] = [
  { id: 701, visible: "2026-12-13T15:10:00Z", sido: SIDO.gyeongnam }, // 00:10 KST — 앞날 저녁 회차에 붙는다.
  { id: 702, visible: "2026-12-13T11:00:00Z", sido: SIDO.gyeongnam }, // 앞날 — 오늘 줄이 아니다.
  ...[703, 704, 705, 706, 707].map((id) => ({ id, visible: "2026-12-13T23:00:10Z", sido: id === 707 ? SIDO.busan : SIDO.gyeongnam })),
  { id: 708, visible: "2026-12-14T00:05:10Z", sido: SIDO.gyeongnam },
  { id: 709, visible: "2026-12-14T00:05:10Z", sido: SIDO.busan },
  { id: 710, visible: "2026-12-14T00:31:10Z", sido: SIDO.gyeongnam }, // 재처리 build — 그 앞 정기 회차에 붙는다.
  { id: 711, visible: "2026-12-14T01:05:10Z", sido: null },
  { id: 712, visible: "2026-12-14T01:05:10Z", sido: SIDO.gyeongnam, observations: 2 },
];

async function seedMarts(owner: TestSql): Promise<{ noticeBuild: string; resultBuild: string }> {
  const attempts = [...NOTICES.map((notice) => notice.id), 721, 722, 723];
  await owner.unsafe(`
    insert into core.organization (organization_id, type, canonical_name) overriding system value values (41, 'school', null);
    insert into core.code_scheme (namespace, owner, version_policy, valid_time_policy)
    values ('eat:auction-location-sido', 'eat', 'immutable', 'open'), ('eat:organization', 'eat', 'immutable', 'open'),
           ('svg-maps:south-korea-sido', 'svg-maps', 'immutable', 'open')
    on conflict (namespace) do nothing;
    insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
    values (${SIDO.gyeongnam}, (select code_scheme_id from core.code_scheme where namespace = 'eat:auction-location-sido'), '48'),
           (${SIDO.busan}, (select code_scheme_id from core.code_scheme where namespace = 'eat:auction-location-sido'), '26'),
           (9161, (select code_scheme_id from core.code_scheme where namespace = 'eat:organization'), 'ORG-41'),
           (9201, (select code_scheme_id from core.code_scheme where namespace = 'svg-maps:south-korea-sido'), 'south-gyeongsang');
    insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values ${attempts.map((id) => `(${id}, 'eat', 'external-${id}')`).join(", ")};
    insert into ingest.request_unit
      (request_unit_id, run_id, source, endpoint, request_params, request_params_hash, expected_count, observed_count, status)
    overriding system value values (9301, '${RUN.prev}', 'eat', 'bid-list', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
    insert into ingest.raw_blob (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
    values ('${"c".repeat(64)}', 'raw/eat/bid-list/c.xml.gz', 10, 'application/xml', 'gzip', '2026-12-13T10:50:30Z');
    insert into ingest.raw_observation
      (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
    overriding system value values (9303, '${RUN.prev}', 9301, 'eat', 'bid-list', '{}', '2026-12-13T10:50:30Z', 200, '${"c".repeat(64)}');
    insert into core.organization_identifier (organization_id, code_value_id, observation_id) values (41, 9161, 9303);
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (9161, '김해대곡초등학교', 'und', '2026-12-13T10:50:30Z', 9303),
           (${SIDO.gyeongnam}, '경남', 'und', '2026-12-13T10:50:30Z', 9303),
           (${SIDO.busan}, '부산', 'und', '2026-12-13T10:50:30Z', 9303);
    -- 경남 공고지역 시도만 검토된 도형 매핑이 있다. 부산은 지도에서 빠지고 목록에는 남아야 한다.
    insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
    values (${SIDO.gyeongnam}, 9201, 'exact', '2012-06-30T15:00:00Z', 9303, 'reviewed');
    insert into ingest.normalized_record
      (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
    overriding system value values ${attempts.map((id) => `(${id + 9000}, 9303, 'auction.v1', 'external-${id}', '{}', 'eat-v1', '2026-12-13T10:50:40Z')`).join(", ")};
    insert into core.auction_revision
      (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status, title,
       announced_at, deadline_at, opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed,
       source_category_label)
    overriding system value values
    ${attempts.map((id) => `(${id + 9100}, ${id}, ${id + 9000}, 9303, '${id.toString(16).padStart(64, "0")}', 'E261210-${id}-0', 'OPEN',
      '급식 식재료 구매 ${id}', '2026-12-10T00:00:00Z', null, '2026-12-14T01:00:00Z', 6924920.00, null, 'KRW', null, null, false, '가금류')`).join(", ")};
    insert into core.supplier_party (supplier_party_id, type, canonical_name) overriding system value values (77, 'company', null);
    insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
    values ('00000000-0000-4000-9000-000000000001', 'eat', 'eat-today', 'planned', '2026-12-14T00:00:00Z');
  `);
  const [noticeBuild] = await owner<{ build_id: string }[]>`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
    values ('open_auction_snapshot', '00000000-0000-4000-9000-000000000001', 'mart-r1', ${"a".repeat(40)}, 'eat:auction-location-sigungu',
      'building', '2026-12-14T01:05:00Z', '2026-12-14T01:05:00Z')
    returning build_id::text`;
  const [resultBuild] = await owner<{ build_id: string }[]>`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
    values ('org_round_summary', '00000000-0000-4000-9000-000000000001', 'mart-r1', ${"a".repeat(40)}, 'eat:auction-location-sigungu',
      'building', '2026-12-14T01:05:00Z', '2026-12-14T01:05:00Z')
    returning build_id::text`;
  const notice = noticeBuild?.build_id ?? "";
  const result = resultBuild?.build_id ?? "";
  for (const row of NOTICES) {
    for (let observation = 0; observation < (row.observations ?? 1); observation += 1) {
      // 관측이 여럿인 공고는 가장 나중 관측의 칸을 쓴다 — 기초금액으로 어느 관측인지 가린다.
      await owner`
        insert into mart.open_auction_snapshot
          (build_id, auction_attempt_id, observed_at, observation_id, organization_id, organization_label, closes_at, terms_revision_id, title,
           base_amount, currency, region_sido_code_value_id, first_visible_at, item_label)
        values (${notice}::bigint, ${row.id}, ${Temporal.Instant.from(row.visible).add({ seconds: observation }).toString()}::timestamptz, 9303,
          41, '김해대곡초등학교', '2026-12-16T01:00:00Z', ${row.id + 9100}, ${`새 공고 ${row.id}`}, ${observation === 0 ? "1000000.00" : "2000000.00"}, 'KRW',
          ${row.sido}, ${row.visible}::timestamptz, '축산물')`;
    }
  }
  await owner`
    insert into mart.org_round_summary
      (build_id, auction_attempt_id, auction_revision_id, organization_id, announced_at, opened_at, floor_rate, base_amount, currency,
       awarded_bid_rate, list_count, winner_supplier_party_id, lineage_status, region_sido_code_value_id, result_visible_at, quarantine_reason)
    values
      (${result}::bigint, 721, 9821, 41, '2026-12-10T00:00:00Z', '2026-12-14T01:00:00Z', 90.000, 6924920.00, 'KRW', 90.0520, 39, 77, 'observed',
       ${SIDO.gyeongnam}, '2026-12-14T01:05:10Z', null),
      (${result}::bigint, 722, 9822, 41, '2026-12-10T00:00:00Z', '2026-12-14T01:00:00Z', 90.000, 6924920.00, 'KRW', null, 0, null, 'observed',
       ${SIDO.busan}, '2026-12-14T01:05:10Z', null),
      (${result}::bigint, 723, 9823, 41, '2026-12-10T00:00:00Z', '2026-12-14T01:00:00Z', 90.000, 6924920.00, 'KRW', null, 3, null, 'observed',
       ${SIDO.busan}, '2026-12-14T01:05:10Z', 'opening-gap-over-45-days')`;
  return { noticeBuild: notice, resultBuild: result };
}

async function activate(owner: TestSql, buildId: string): Promise<void> {
  await owner`update mart.build set status = 'verified', computed_at = '2026-12-14T01:05:05Z', row_count = 1 where build_id = ${buildId}::bigint`;
  await owner`update mart.build set status = 'active', activated_at = '2026-12-14T01:05:10Z' where build_id = ${buildId}::bigint`;
}

/** 배포 권한 파일(db-provisioning.sql)이 준 권한만으로 읽는다 — api 역할 연결이다. */
function useCaseOf(api: TestSql, pageSize = 20): ReadIntakeToday {
  const reader = new DrizzleIntakeTodayReader(drizzle({ client: api }) as unknown as IntakeTodayDatabase);
  return new ReadIntakeToday(reader, fixedClock(asOf), { pageSize, perRun: 3 });
}

function input(overrides: Partial<IntakeTodayInput> = {}): IntakeTodayInput {
  return { kind: "notices", sidoId: null, eligibilityAreaIds: null, runId: null, cursor: null, ...overrides };
}

/**
 * 참가제한지역(`eat:eligibility-area`) 코드다. 공고지역 시도(`SIDO`)와 다른 체계라 id도 따로 둔다 — 같은 `15`·`26` 자리가 두 체계에 있어도
 * 같은 값으로 읽지 않는다(AGENTS 6).
 */
const AREA = { gyeongnamAll: 9401, gimhae: 9402, busanAll: 9403 } as const;

/**
 * 제한지역 줄(`core.auction_revision_code_value`)을 심는다. 개정본 id는 공고 id + 9100(새 공고의 `terms_revision_id`)이고 결과는 회차 요약의
 * `auction_revision_id`(공고 id + 9100)다. 공고 706·710과 결과 722는 일부러 제한지역을 관측하지 않은 줄이다.
 *
 * | 공고 | 공고지역 | 제한지역 | 그 밖 |
 * | 701 | 경남 | 김해시 | 앞날 저녁 회차(prev) |
 * | 702 | 경남 | 김해시 | 앞날이라 오늘 줄이 아님 |
 * | 703 | 경남 | 경남 전체 | |
 * | 704 | 경남 | 김해시, 부산 전체 | |
 * | 705 | 경남 | 부산 전체 | |
 * | 706 | 경남 | (미관측) | |
 * | 707 | 부산 | 김해시 | 공고지역은 부산이고 제한은 김해 — 두 체계가 다른 사실이다 |
 * | 708 | 경남 | 경남 전체, 김해시 | |
 * | 709 | 부산 | 부산 전체 | |
 * | 710 | 경남 | (미관측) | |
 * | 711 | (모름) | 김해시 | |
 * | 712 | 경남 | 부산 전체 | 관측 둘 — 앞 관측의 개정본은 경남 전체·김해시, 가장 나중 관측은 부산 전체 |
 */
async function seedEligibility(owner: TestSql, noticeBuild: string): Promise<void> {
  await owner.unsafe(`
    insert into core.code_scheme (namespace, owner, version_policy, valid_time_policy)
    values ('eat:eligibility-area', 'eat', 'immutable', 'open') on conflict (namespace) do nothing;
    insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
    values (${AREA.gyeongnamAll}, (select code_scheme_id from core.code_scheme where namespace = 'eat:eligibility-area'), '15000'),
           (${AREA.gimhae}, (select code_scheme_id from core.code_scheme where namespace = 'eat:eligibility-area'), '15653'),
           (${AREA.busanAll}, (select code_scheme_id from core.code_scheme where namespace = 'eat:eligibility-area'), '26000');
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) values
      (9801, ${AREA.gimhae}, 'eligibility_area'), (9802, ${AREA.gimhae}, 'eligibility_area'),
      (9803, ${AREA.gyeongnamAll}, 'eligibility_area'),
      (9804, ${AREA.gimhae}, 'eligibility_area'), (9804, ${AREA.busanAll}, 'eligibility_area'),
      (9805, ${AREA.busanAll}, 'eligibility_area'),
      (9807, ${AREA.gimhae}, 'eligibility_area'),
      (9808, ${AREA.gyeongnamAll}, 'eligibility_area'), (9808, ${AREA.gimhae}, 'eligibility_area'),
      (9809, ${AREA.busanAll}, 'eligibility_area'),
      (9811, ${AREA.gimhae}, 'eligibility_area'),
      (9812, ${AREA.busanAll}, 'eligibility_area'),
      (9821, ${AREA.gimhae}, 'eligibility_area'),
      (9823, ${AREA.gimhae}, 'eligibility_area');
  `);
  // 공고 712의 앞 관측은 다른 개정본(708의 것)을 읽는다. 거름은 가장 나중 관측을 고른 뒤에 걸려야 하므로 앞 관측의 지역은 영향이 없어야 한다.
  await owner`
    update mart.open_auction_snapshot set terms_revision_id = 9808
     where build_id = ${noticeBuild}::bigint and auction_attempt_id = 712
       and observed_at = (select min(observed_at) from mart.open_auction_snapshot where build_id = ${noticeBuild}::bigint and auction_attempt_id = 712)`;
}

describe("오늘 수집 reader·use case(PostgreSQL)", () => {
  test("build 전에는 회차 띠만 있고 줄이 없으며, build 뒤에는 회차마다 위 3줄과 회차 건수를 api 역할 권한으로 낸다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      const read = async (overrides: Partial<IntakeTodayInput> = {}, pageSize = 20) =>
        Effect.runPromise(useCaseOf(api, pageSize).execute(input(overrides)));

      // build 전: 회차는 끝났어도 활성 build가 없으니 줄도 계보도 없다. 회차 띠는 그 날 끝난 정기·정리 회차다.
      const before = await read();
      expect(before.rows).toEqual([]);
      expect(before.lineage).toBeNull();
      expect(before.overview.sampleCount).toBe(0);
      expect(before.overview.runs.map((entry) => [entry.runId, entry.reconcile, entry.count])).toEqual([
        [RUN.reconcile, true, 0],
        [RUN.open1, false, 0],
        [RUN.open2, false, 0],
        [RUN.open3, false, 0],
      ]);
      const wire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(before));
      expect(wire.meta).toMatchObject({ day: "2026-12-14", calculationVersion: "intake-today-1", sampleCount: 0 });
      expect(wire.meta.lineage.buildId).toBeNull();
      // 쪽 키를 보냈는데 build가 없으면 그 줄도 없다 — 빈 쪽으로 위장하지 않는다.
      const missingBefore = await Effect.runPromise(Effect.flip(useCaseOf(api).execute(input({ cursor: 701n }))));
      expect(missingBefore).toBeInstanceOf(IntakeTodayCursorMissing);

      await activate(owner, builds.noticeBuild);
      const after = await read();
      expect(after.lineage?.buildId.toString()).toBe(builds.noticeBuild);
      // 앞날 회차 하나가 오늘 00:10 줄을 받아 띠에 들어오고, build 뒤에 끝난 회차(open3)는 0건이다. 재처리·관측 뒤 회차는 없다.
      expect(after.overview.runs.map((entry) => [entry.runId, entry.count])).toEqual([
        [RUN.prev, 1],
        [RUN.reconcile, 5],
        [RUN.open1, 3],
        [RUN.open2, 2],
        [RUN.open3, 0],
      ]);
      expect(after.overview.sampleCount).toBe(11);
      // 줄은 최근 회차 먼저, 회차마다 위 3줄이다. 앞날 줄(702)은 없다.
      expect(after.rows.map((row) => [Number(row.auctionAttemptId), row.runId, row.runRowCount])).toEqual([
        [712, RUN.open2, 2], [711, RUN.open2, 2],
        [710, RUN.open1, 3], [709, RUN.open1, 3], [708, RUN.open1, 3],
        [707, RUN.reconcile, 5], [706, RUN.reconcile, 5], [705, RUN.reconcile, 5],
        [701, RUN.prev, 1],
      ]);
      expect(after.nextCursor).toBeNull();
      // 관측이 둘인 공고는 가장 나중 관측 하나이고 기관 라벨·공고지역이 코드 참조로 붙는다.
      const latest = after.rows[0];
      expect(String(latest?.baseAmount?.amount)).toBe("2000000.00");
      expect(latest?.title).toBe("새 공고 712");
      expect(latest?.itemLabel).toBe("축산물");
      expect(latest?.organization).toEqual({ organizationId: 41n, label: "김해대곡초등학교" });
      expect(latest?.sido).toMatchObject({ codeValueId: BigInt(SIDO.gyeongnam), code: "48", scheme: "eat:auction-location-sido", label: "경남" });

      // 시도별 건수: 도형 매핑은 검토된 것만 싣고, 공고지역 모름은 따로 센다.
      expect(after.overview.sidos.map((entry) => [Number(entry.sido.codeValueId), entry.shapeKeys, entry.count])).toEqual([
        [SIDO.gyeongnam, ["south-gyeongsang"], 8],
        [SIDO.busan, [], 2],
      ]);
      expect(after.overview.unknownRegionCount).toBe(1);

      // `이 회차 N건`을 누르면 그 회차 줄 전부다.
      const reconcile = await read({ runId: RUN.reconcile });
      expect(reconcile.rows.map((row) => Number(row.auctionAttemptId))).toEqual([707, 706, 705, 704, 703]);

      // 시도 거름: 회차 건수도 거름 안에서 센다. 회차 띠는 거름 없이 그대로다.
      const busan = await read({ sidoId: BigInt(SIDO.busan) });
      expect(busan.rows.map((row) => [Number(row.auctionAttemptId), row.runRowCount])).toEqual([[709, 1], [707, 1]]);
      expect(busan.overview.sampleCount).toBe(11);

      // 쪽 나눔: 앞 쪽 마지막 줄 다음부터 잇고, 오늘 줄에 없는 쪽 키는 400 실패다.
      const first = await read({}, 2);
      expect(first.rows.map((row) => Number(row.auctionAttemptId))).toEqual([712, 711]);
      expect(first.nextCursor).toBe(711n);
      const second = await read({ cursor: 711n }, 2);
      expect(second.rows.map((row) => Number(row.auctionAttemptId))).toEqual([710, 709]);
      const gone = await Effect.runPromise(Effect.flip(useCaseOf(api).execute(input({ cursor: 702n }))));
      expect(gone).toBeInstanceOf(IntakeTodayCursorMissing);

      intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(after));
    });
  });

  test("개찰 결과는 회차 요약의 결과 시각으로 오늘 줄을 고르고 격리된 회차와 다른 갈래 회차를 섞지 않는다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await activate(owner, builds.resultBuild);
      const results = await Effect.runPromise(useCaseOf(api).execute(input({ kind: "results" })));
      // 결과 갈래는 poll-results·poll-open·정리 회차다. 01:05:10 결과는 그 직전에 끝난 poll-open(01:05)에 붙는다.
      expect(results.overview.runs.map((entry) => [entry.runId, entry.count])).toEqual([
        [RUN.reconcile, 0],
        [RUN.open1, 0],
        [RUN.open2, 2],
        [RUN.results1, 0],
        [RUN.open3, 0],
      ]);
      expect(results.overview.sampleCount).toBe(2);
      expect(results.rows.map((row) => Number(row.auctionAttemptId))).toEqual([722, 721]);
      const awarded = results.rows.find((row) => row.auctionAttemptId === 721n);
      expect(awarded).toMatchObject({ kind: "results", title: "급식 식재료 구매 721", displayBidNo: "E261210-721-0", listCount: 39 });
      if (awarded?.kind !== "results") throw new Error("결과 줄이어야 한다");
      expect(awarded.winner?.supplierPartyId).toBe(77n);
      expect(String(awarded.awardedBidRate)).toBe("90.0520");
      expect(awarded.openedAt?.toString()).toBe("2026-12-14T01:00:00Z");
      const unawarded = results.rows.find((row) => row.auctionAttemptId === 722n);
      if (unawarded?.kind !== "results") throw new Error("결과 줄이어야 한다");
      expect(unawarded.winner).toBeNull();
      expect(awarded.itemLabel).toBe("가금류");
      const wire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(results));
      expect(wire.kind).toBe("results");
      // 품목은 요청한 쪽에만 싣는다 — 옛 web이 모르는 key를 받지 않는다.
      expect(wire.rows.every((row) => !("itemLabel" in row))).toBe(true);
      const withItem = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(results, true));
      expect(withItem.rows.find((row) => row.auctionAttemptId === "721")?.itemLabel).toBe("가금류");
    });
  });

  test("참가제한지역 거름은 새 공고의 줄·회차 띠·시도별 건수·표본 수를 같은 줄로 세고 줄의 시도는 공고지역 그대로 둔다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await seedEligibility(owner, builds.noticeBuild);
      await activate(owner, builds.noticeBuild);
      const read = async (overrides: Partial<IntakeTodayInput> = {}, pageSize = 20) =>
        Effect.runPromise(useCaseOf(api, pageSize).execute(input(overrides)));
      const ids = (today: Awaited<ReturnType<typeof read>>) => today.rows.map((row) => Number(row.auctionAttemptId));
      const runCounts = (today: Awaited<ReturnType<typeof read>>) => today.overview.runs.map((entry) => [entry.runId, entry.count]);
      const sidoCounts = (today: Awaited<ReturnType<typeof read>>) => today.overview.sidos.map((entry) => [Number(entry.sido.codeValueId), entry.count]);

      // 거름 없음: 오늘 줄 11건이고 거름 기준 record가 없다 — 지금 응답과 같다.
      const all = await read();
      expect(all.overview.sampleCount).toBe(11);
      expect(all.overview.eligibility).toBeNull();

      // 손으로 센 값(김해시 하나): 오늘 줄 11건 중 제한지역이 김해시를 포함한 줄은 701·704·707·708·711 다섯이다. 703(경남 전체)·705·709는 다른 코드만 열었고
      // 712는 가장 나중 관측이 부산 전체라 앞 관측(김해시)은 영향이 없다. 706·710은 제한지역을 관측하지 못했다. 5 + 4 + 2 = 11.
      const gimhae = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)] });
      expect(ids(gimhae)).toEqual([711, 708, 707, 704, 701]);
      expect(gimhae.overview.sampleCount).toBe(5);
      expect(gimhae.overview.eligibility).toEqual({ areaCount: 1, unobservedCount: 2 });
      // 회차 띠 건수도 거른 줄로 센다: prev 701, reconcile 704·707, open1 708, open2 711. 줄의 `이 회차 N건`과 같은 집합이다.
      expect(gimhae.overview.runs.map((entry) => [entry.runId, entry.count])).toEqual([
        [RUN.prev, 1], [RUN.reconcile, 2], [RUN.open1, 1], [RUN.open2, 1], [RUN.open3, 0],
      ]);
      expect(gimhae.rows.map((row) => [Number(row.auctionAttemptId), row.runRowCount])).toEqual([[711, 1], [708, 1], [707, 2], [704, 2], [701, 1]]);
      // 시도별 건수는 거른 줄을 공고지역 시도로 센다: 경남 701·704·708, 부산 707(제한은 김해여도 공고지역은 부산), 모름 711.
      expect(gimhae.overview.sidos.map((entry) => [Number(entry.sido.codeValueId), entry.count])).toEqual([[SIDO.gyeongnam, 3], [SIDO.busan, 1]]);
      expect(gimhae.overview.unknownRegionCount).toBe(1);
      // 줄의 시도는 거른 뒤에도 공고지역이다. 707은 공고지역 부산이다.
      expect(gimhae.rows.find((row) => row.auctionAttemptId === 707n)?.sido).toMatchObject({ code: "26", scheme: "eat:auction-location-sido" });

      // 코드 하나를 시도 전체 코드로 넓히지 않는다: 경남 전체를 고르면 703·708만 잡고 김해시만 연 공고는 빠진다.
      const gyeongnamAll = await read({ eligibilityAreaIds: [BigInt(AREA.gyeongnamAll)] });
      expect(ids(gyeongnamAll)).toEqual([708, 703]);
      // 앞날 회차(prev)는 거른 줄이 하나도 붙지 않으면 띠에서 빠진다 — 그 날 끝난 회차만 0건으로 남는다.
      expect(runCounts(gyeongnamAll)).toEqual([[RUN.reconcile, 1], [RUN.open1, 1], [RUN.open2, 0], [RUN.open3, 0]]);
      expect(sidoCounts(gyeongnamAll)).toEqual([[SIDO.gyeongnam, 2]]);
      // 둘을 함께 고르면 하나라도 포함한 줄이다(합집합). 같은 줄을 두 번 세지 않는다 — 708은 두 코드를 모두 연다.
      const both = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae), BigInt(AREA.gyeongnamAll)] });
      expect(ids(both)).toEqual([711, 708, 707, 704, 703, 701]);
      expect(both.overview.sampleCount).toBe(6);
      expect(both.overview.eligibility).toEqual({ areaCount: 2, unobservedCount: 2 });
      expect(runCounts(both)).toEqual([[RUN.prev, 1], [RUN.reconcile, 3], [RUN.open1, 1], [RUN.open2, 1], [RUN.open3, 0]]);
      expect(sidoCounts(both)).toEqual([[SIDO.gyeongnam, 4], [SIDO.busan, 1]]);
      expect(both.overview.unknownRegionCount).toBe(1);
      // 가장 나중 관측이 기준이다. 712의 앞 관측은 김해시를 열었지만 지금 관측은 부산 전체라 부산 전체를 고를 때만 잡힌다.
      const busanAll = await read({ eligibilityAreaIds: [BigInt(AREA.busanAll)] });
      expect(ids(busanAll)).toEqual([712, 709, 705, 704]);
      expect(runCounts(busanAll)).toEqual([[RUN.reconcile, 2], [RUN.open1, 1], [RUN.open2, 1], [RUN.open3, 0]]);
      expect(sidoCounts(busanAll)).toEqual([[SIDO.gyeongnam, 3], [SIDO.busan, 1]]);
      expect(busanAll.overview.unknownRegionCount).toBe(0);

      // 다른 체계의 id는 거름에 쓰이지 않는다: 공고지역 시도 id만 보내면 아무 줄도 통과하지 않고 `areaCount`가 0으로 그 사실을 말한다.
      const wrongScheme = await read({ eligibilityAreaIds: [BigInt(SIDO.gyeongnam)] });
      expect(wrongScheme.rows).toEqual([]);
      expect(wrongScheme.overview.sampleCount).toBe(0);
      expect(wrongScheme.overview.eligibility).toEqual({ areaCount: 0, unobservedCount: 2 });
      expect(runCounts(wrongScheme)).toEqual([[RUN.reconcile, 0], [RUN.open1, 0], [RUN.open2, 0], [RUN.open3, 0]]);
      expect(wrongScheme.overview.sidos).toEqual([]);
      expect(wrongScheme.overview.unknownRegionCount).toBe(0);
      const mixed = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae), BigInt(SIDO.gyeongnam)] });
      expect(mixed.overview.eligibility?.areaCount).toBe(1);
      expect(ids(mixed)).toEqual([711, 708, 707, 704, 701]);

      // 공고지역 시도 거름과 함께: 줄은 둘의 교집합이고 시도별 건수는 시도 거름과 무관한 채 참가제한지역 거름만 따른다.
      const busanLocated = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)], sidoId: BigInt(SIDO.busan) });
      expect(ids(busanLocated)).toEqual([707]);
      expect(busanLocated.overview.sidos.map((entry) => [Number(entry.sido.codeValueId), entry.count])).toEqual([[SIDO.gyeongnam, 3], [SIDO.busan, 1]]);

      // 쪽 나눔과 쪽 키: 쪽 키는 같은 거름 안의 줄이어야 한다. 오늘 줄이어도 거름 밖이면(703) 400 실패다.
      const first = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)] }, 2);
      expect(ids(first)).toEqual([711, 708]);
      expect(first.nextCursor).toBe(708n);
      const second = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)], cursor: 708n }, 2);
      expect(ids(second)).toEqual([707, 704]);
      const outside = await Effect.runPromise(Effect.flip(useCaseOf(api).execute(input({ eligibilityAreaIds: [BigInt(AREA.gimhae)], cursor: 703n }))));
      expect(outside).toBeInstanceOf(IntakeTodayCursorMissing);
      // 회차 하나의 줄 전부도 같은 거름 안이다: reconcile 회차의 오늘 줄은 703~707이지만 거름 안은 704·707이다.
      const reconcile = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)], runId: RUN.reconcile });
      expect(ids(reconcile)).toEqual([707, 704]);

      // 공개 응답: 거름 기준이 meta에 실리고 거름 없는 응답에는 그 key가 없다 — 옛 web이 모르는 key를 받지 않는다.
      const filteredWire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(gimhae));
      expect(filteredWire.meta.eligibility).toEqual({ scheme: "eat:eligibility-area", areaCount: 1, unobservedCount: 2 });
      expect(filteredWire.meta.sampleCount).toBe(5);
      const plainWire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(all));
      expect("eligibility" in plainWire.meta).toBe(false);
    });
  });

  test("참가제한지역 거름은 개찰 결과도 회차 요약의 개정본으로 거르고 격리된 회차를 세지 않으며 활성 build 전에도 기준을 낸다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await seedEligibility(owner, builds.noticeBuild);
      const read = async (overrides: Partial<IntakeTodayInput> = {}) =>
        Effect.runPromise(useCaseOf(api).execute(input({ kind: "results", ...overrides })));

      // build 전: 줄은 없지만 거름 기준은 있다. 고른 코드가 이 체계에 속하는지는 build와 무관하게 센다.
      const before = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)] });
      expect(before.rows).toEqual([]);
      expect(before.overview.eligibility).toEqual({ areaCount: 1, unobservedCount: 0 });

      await activate(owner, builds.resultBuild);
      // 손으로 센 값: 결과 줄은 721(김해시)·722(제한지역 미관측)이고 723은 격리라 줄이 아니다. 김해시를 고르면 721만 남고 722는 미관측 1건이다.
      // 723도 김해시를 열었지만 격리 회차라 세지 않는다.
      const gimhae = await read({ eligibilityAreaIds: [BigInt(AREA.gimhae)] });
      expect(gimhae.rows.map((row) => Number(row.auctionAttemptId))).toEqual([721]);
      expect(gimhae.overview.sampleCount).toBe(1);
      expect(gimhae.overview.eligibility).toEqual({ areaCount: 1, unobservedCount: 1 });
      // 결과 줄의 시도도 공고지역이다. 721은 공고지역 경남이다.
      expect(gimhae.rows[0]?.sido).toMatchObject({ code: "48", scheme: "eat:auction-location-sido" });
      expect(gimhae.overview.sidos.map((entry) => [Number(entry.sido.codeValueId), entry.count])).toEqual([[SIDO.gyeongnam, 1]]);
      expect(gimhae.overview.runs.map((entry) => [entry.runId, entry.count])).toEqual([
        [RUN.reconcile, 0], [RUN.open1, 0], [RUN.open2, 1], [RUN.results1, 0], [RUN.open3, 0],
      ]);
      const busanAll = await read({ eligibilityAreaIds: [BigInt(AREA.busanAll)] });
      expect(busanAll.rows).toEqual([]);
      expect(busanAll.overview.eligibility).toEqual({ areaCount: 1, unobservedCount: 1 });
      const wire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(gimhae, true));
      expect(wire.kind).toBe("results");
      expect(wire.meta.eligibility).toEqual({ scheme: "eat:eligibility-area", areaCount: 1, unobservedCount: 1 });
    });
  });

  test("홈 전국 칸: 오늘 결과의 낙찰 업체 순위는 결과 줄의 낙찰 업체와 같은 수이고 최근 목록은 회차로 자르지 않으며 시도로 거른다(#1243)", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await activate(owner, builds.resultBuild);
      const results = await Effect.runPromise(useCaseOf(api).execute(input({ kind: "results", include: { recent: true, winners: true, itemCounts: false } })));

      // 오늘 결과는 721(업체 77 낙찰)·722(낙찰 업체 미관측)다. 723은 격리라 세지 않는다.
      expect(results.winners).toEqual({ results: 2, awarded: 1, top: [{ rank: 1, supplierPartyId: 77n, label: null, auctionCount: 1 }] });
      const counted = new Map<bigint, number>();
      for (const row of results.recent?.rows ?? []) {
        if (row.kind === "results" && row.winner !== null) counted.set(row.winner.supplierPartyId, (counted.get(row.winner.supplierPartyId) ?? 0) + 1);
      }
      expect(new Map(results.winners?.top.map((entry) => [entry.supplierPartyId, entry.auctionCount]))).toEqual(counted);
      expect(results.recent?.total).toBe(2);

      const busan = await Effect.runPromise(useCaseOf(api).execute(input({ kind: "results", sidoId: BigInt(SIDO.busan), include: { recent: true, winners: true, itemCounts: false } })));
      expect(busan.recent?.rows.map((row) => Number(row.auctionAttemptId))).toEqual([722]);
      // 순위는 시도 거름과 상관없이 오늘 전체로 센다.
      expect(busan.winners?.results).toBe(2);
      const wire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(busan));
      expect(wire.kind === "results" && wire.winners?.top[0]).toEqual({ rank: 1, supplierPartyId: "77", name: null, auctionCount: 1 });
    });
  });

  test("홈 전국 칸: 새 공고 품목 수는 최신 관측의 원자로 늘 오늘 전체를 세고 최근 목록은 품목·미표시·찾기·시도로 거르며 앞날 마지막 새 공고 날을 낸다(#1243)", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await activate(owner, builds.noticeBuild);
      await owner.unsafe(`
        insert into core.code_scheme (namespace, owner, version_policy, valid_time_policy) values ('eatbid:auction-item', 'eatbid', 'immutable', 'open')
        on conflict (namespace) do nothing;
        insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
        values (9501, (select code_scheme_id from core.code_scheme where namespace = 'eatbid:auction-item'), '육류'),
               (9502, (select code_scheme_id from core.code_scheme where namespace = 'eatbid:auction-item'), '가금류');
      `);
      // 703 육류, 704 육류·가금류, 708 가금류다. 712는 앞 관측에만 가금류가 붙어 있어 가장 나중 관측으로는 품목 미표시다.
      const snapshotOf = async (attempt: number, latest: boolean) => {
        const [found] = await owner<{ id: string }[]>`
          select open_auction_snapshot_id::text as id from mart.open_auction_snapshot
           where build_id = ${builds.noticeBuild}::bigint and auction_attempt_id = ${attempt}
           order by observed_at ${owner.unsafe(latest ? "desc" : "asc")} limit 1`;
        return found?.id ?? "";
      };
      for (const [attempt, item, latest] of [[703, 9501, true], [704, 9501, true], [704, 9502, true], [708, 9502, true], [712, 9502, false]] as const) {
        await owner`insert into mart.open_auction_snapshot_item (open_auction_snapshot_id, item_code_value_id) values (${await snapshotOf(attempt, latest)}::bigint, ${item})`;
      }
      const read = (overrides: Partial<IntakeTodayInput>) => Effect.runPromise(useCaseOf(api).execute(input({
        include: { recent: true, winners: false, itemCounts: true }, ...overrides,
      })));

      const all = await read({});
      // 오늘 새 공고는 701·703~712의 11건이다(702는 앞날).
      expect(all.itemCounts?.items.filter((entry) => entry.count > 0)).toEqual([{ item: "육류", count: 2 }, { item: "가금류", count: 2 }]);
      expect(all.itemCounts?.unknownItemCount).toBe(8);
      expect(all.recent?.total).toBe(11);
      expect(String(all.recent?.lastNoticeDay)).toBe("2026-12-13");

      const meat = await read({ filter: { items: ["육류"], itemUnknown: null, searchText: null } });
      expect(meat.recent?.rows.map((row) => Number(row.auctionAttemptId))).toEqual([704, 703]);
      // 품목 수는 거름과 상관없이 같다 — 단추의 수가 누를 때마다 바뀌지 않는다.
      expect(meat.itemCounts).toEqual(all.itemCounts);
      expect((await read({ filter: { items: null, itemUnknown: "only", searchText: null } })).recent?.total).toBe(8);
      expect((await read({ filter: { items: ["가금류"], itemUnknown: "include", searchText: null } })).recent?.total).toBe(10);
      expect((await read({ filter: { items: null, itemUnknown: null, searchText: "새 공고 712" } })).recent?.rows.map((row) => Number(row.auctionAttemptId)))
        .toEqual([712]);
      const busan = await read({ sidoId: BigInt(SIDO.busan) });
      expect(busan.recent?.rows.map((row) => Number(row.auctionAttemptId))).toEqual([709, 707]);
      expect(busan.itemCounts).toEqual(all.itemCounts);
      const wire = intakeTodayV1ResponseSchema.parse(toIntakeTodayResponse(meat));
      expect(wire.kind === "notices" && wire.recent?.total).toBe(2);
    });
  });

  test("홈 전국 칸: 개찰 예정 수는 회차 요약의 개찰 시각으로 오늘을 세고 격리·공고취소를 빼며 오늘이 없으면 다음 개찰일, 14일 안에 없으면 없음이다(#1243)", async () => {
    await withDatabase(async ({ owner, api }) => {
      await seedRuns(owner);
      const builds = await seedMarts(owner);
      await activate(owner, builds.resultBuild);
      const reader = new DrizzleIntakeTodayReader(drizzle({ client: api }) as unknown as IntakeTodayDatabase);
      const openings = (at: Temporal.Instant = asOf) => Effect.runPromise(new ReadIntakeOpenings(reader, fixedClock(at)).execute());

      // 오늘 10:00 KST에 721(경남)·722(부산)가 개찰한다. 723은 격리라 빠진다. 이미 개찰한 공고도 하루 수에 든다.
      const today = await openings();
      expect(today.opening).toMatchObject({ day: "2026-12-14", today: true, total: 2, unknownRegionCount: 0 });
      expect(today.opening?.sidos.map((entry) => [entry.sido.code, entry.shapeKeys, entry.count])).toEqual([["48", ["south-gyeongsang"], 1], ["26", [], 1]]);
      const wire = intakeOpeningsV1ResponseSchema.parse(toIntakeOpeningsResponse(today));
      expect(wire.kind === "rows" && wire.bySido.sidos.length).toBe(2);

      // 최신 개정본의 eaT 상태 이름이 공고취소면 세지 않는다.
      await owner`update core.auction_revision set source_status = '공고취소' where auction_revision_id = 9822`;
      expect((await openings()).opening).toMatchObject({ total: 1 });

      // 오늘 개찰이 없으면 다음 개찰일이다 — 토요일(12-12)에 열면 월요일(12-14)이고 화면은 요일을 붙인다. 활성 build의 행은 바꿀 수 없어 시계로 옮긴다.
      expect((await openings(Temporal.Instant.from("2026-12-12T01:00:00Z"))).opening).toMatchObject({ day: "2026-12-14", today: false, total: 1 });
      // 14일 안에 개찰이 없으면 없음이다.
      expect((await openings(Temporal.Instant.from("2026-11-20T01:30:00Z"))).opening).toBeNull();
      expect(intakeOpeningsV1ResponseSchema.parse(toIntakeOpeningsResponse(await openings(Temporal.Instant.from("2026-11-20T01:30:00Z")))).kind).toBe("none");
    });
  });

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});
