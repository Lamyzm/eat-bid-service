import { describe, expect, test } from "bun:test";
import { intakeTodayV1ResponseSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { IntakeTodayCursorMissing, ReadIntakeToday, type IntakeTodayInput } from "../modules/operations/application/intake-today";
import {
  DrizzleIntakeTodayReader,
  type IntakeTodayDatabase,
} from "../modules/operations/infrastructure/drizzle/drizzle-intake-today-reader";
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
  return { kind: "notices", sidoId: null, runId: null, cursor: null, ...overrides };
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

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});
