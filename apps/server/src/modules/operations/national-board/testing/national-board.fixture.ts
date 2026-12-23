/**
 * @module 책임: 전국 현황판 통합 시험의 PostgreSQL 자료다. 지역 코드 사전, 오늘 새 공고와 결과, 개찰 줄을 손으로 셀 수 있을 만큼만 심는다(#1182).
 * 이름과 코드는 지어낸 것이다.
 */
import type { TestSql } from "../../../../../fixtures/disposable-database.fixture";

/** 2026-12-14(월) 10:30 KST다. 그 날은 2026-12-13T15:00Z부터다. */
export const AS_OF = "2026-12-14T01:30:00Z";
/** 줄이 처음 보인 시각 셋이다. 가운데 시각에는 새 공고와 결과가 함께 들어왔고 마이크로초가 있다. */
export const ARRIVED = { first: "2026-12-13T23:00:10Z", both: "2026-12-14T01:05:10.123456Z", last: "2026-12-14T01:20:10Z" } as const;

/** 시군구 `retired`는 eaT가 그만 쓰는 코드다. */
export const REGION = { gyeongnam: 9101, busan: 9102, gimhae: 9111, changwon: 9112, retired: 9113, busanjin: 9121 } as const;

interface NoticeSeed {
  readonly id: number;
  readonly arrivedAt: string;
  readonly sido: number | null;
  readonly sigungu: number | null;
}

/**
 * 오늘 새 공고 8건이다. 709는 어제 보인 공고라 오늘 줄이 아니다. 708은 공고지역 시도가 부산인데 시군구는 창원이다 — 지금의 부모 관계로는 부산에 속하지
 * 않는다.
 */
const NOTICES: readonly NoticeSeed[] = [
  { id: 701, arrivedAt: ARRIVED.both, sido: REGION.gyeongnam, sigungu: REGION.gimhae },
  { id: 702, arrivedAt: ARRIVED.both, sido: REGION.gyeongnam, sigungu: REGION.gimhae },
  { id: 703, arrivedAt: ARRIVED.both, sido: REGION.gyeongnam, sigungu: REGION.changwon },
  { id: 704, arrivedAt: ARRIVED.both, sido: REGION.busan, sigungu: REGION.busanjin },
  { id: 705, arrivedAt: ARRIVED.both, sido: REGION.gyeongnam, sigungu: null },
  { id: 706, arrivedAt: ARRIVED.both, sido: null, sigungu: null },
  { id: 707, arrivedAt: ARRIVED.first, sido: REGION.gyeongnam, sigungu: REGION.gimhae },
  { id: 708, arrivedAt: ARRIVED.first, sido: REGION.busan, sigungu: REGION.changwon },
  { id: 709, arrivedAt: "2026-12-13T14:59:59Z", sido: REGION.gyeongnam, sigungu: REGION.gimhae },
];

interface RoundSeed {
  readonly id: number;
  readonly openedAt: string;
  /** 명단이 처음 보인 시각이다. 명단이 있어도 모를 수 있다. */
  readonly arrivedAt: string | null;
  readonly listCount: number | null;
  readonly sido: number;
  readonly sigungu: number;
  readonly status?: string;
  readonly quarantine?: string;
}

/**
 * 결과는 721(오늘 개찰)과 722(어제 개찰, 결과는 오늘) 둘이다. 오늘 개찰은 721, 723(오후, 결과 전), 726, 727 넷이고, 724는 격리, 725는 취소라 세지
 * 않는다. 726은 명단을 가진 채 mart에 처음 들어와 처음 보인 시각을 모르는 회차다. 727은 아무도 넣지 않아 명단 없이 유찰로 끝난 회차다. 둘 다 결과가
 * 나온 개찰로는 세고, 오늘 들어온 결과로는 세지 않는다.
 */
const ROUNDS: readonly RoundSeed[] = [
  { id: 721, openedAt: "2026-12-14T01:00:00Z", arrivedAt: ARRIVED.both, listCount: 39, sido: REGION.gyeongnam, sigungu: REGION.gimhae },
  { id: 722, openedAt: "2026-12-13T05:00:00Z", arrivedAt: ARRIVED.last, listCount: 39, sido: REGION.busan, sigungu: REGION.busanjin },
  { id: 723, openedAt: "2026-12-14T05:00:00Z", arrivedAt: null, listCount: null, sido: REGION.gyeongnam, sigungu: REGION.changwon },
  { id: 724, openedAt: "2026-12-14T01:00:00Z", arrivedAt: ARRIVED.last, listCount: 39, sido: REGION.gyeongnam, sigungu: REGION.changwon, quarantine: "opening-gap-over-45-days" },
  { id: 725, openedAt: "2026-12-14T01:00:00Z", arrivedAt: null, listCount: null, sido: REGION.gyeongnam, sigungu: REGION.gimhae, status: "공고취소" },
  { id: 726, openedAt: "2026-12-14T02:00:00Z", arrivedAt: null, listCount: 12, sido: REGION.busan, sigungu: REGION.busanjin },
  { id: 727, openedAt: "2026-12-14T01:00:00Z", arrivedAt: null, listCount: null, sido: REGION.gyeongnam, sigungu: REGION.changwon, status: "유찰" },
];

const RUN_ID = "00000000-0000-4000-8000-000000000001";
const RELEASE_ID = "00000000-0000-4000-9000-000000000001";
const OBSERVATION_ID = 9303;

/** 줄마다 하나씩 있는 원천 사실이다. 개정본 id는 공고 id + 9100이다. */
async function seedSource(owner: TestSql): Promise<void> {
  const attempts = [
    ...NOTICES.map((notice) => ({ id: notice.id, status: "OPEN" })),
    ...ROUNDS.map((round) => ({ id: round.id, status: round.status ?? "OPEN" })),
  ];
  const rowsOf = (row: (attempt: { readonly id: number; readonly status: string }) => string) => attempts.map(row).join(", ");
  await owner.unsafe(`
    insert into core.organization (organization_id, type, canonical_name) overriding system value values (41, 'school', null);
    insert into core.supplier_party (supplier_party_id, type, canonical_name) overriding system value values (77, 'company', null);
    insert into ingest.run (run_id, mode, status, build_sha, parser_version, workflow_name, started_at, ended_at, failure_category,
      expected_count, captured_count, published_count, excluded_count)
    values ('${RUN_ID}', 'poll-open', 'published', '${"a".repeat(40)}', 'eat-parser-1', 'o-1', '2026-12-13T10:50:00Z', '2026-12-13T10:51:00Z', null, 1, 1, 1, 0);
    insert into ingest.request_unit (request_unit_id, run_id, source, endpoint, request_params, request_params_hash, expected_count, observed_count, status)
    overriding system value values (9301, '${RUN_ID}', 'eat', 'bid-list', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
    insert into ingest.raw_blob (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
    values ('${"c".repeat(64)}', 'raw/eat/bid-list/c.xml.gz', 10, 'application/xml', 'gzip', '2026-12-13T10:50:30Z');
    insert into ingest.raw_observation (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
    overriding system value values (${OBSERVATION_ID}, '${RUN_ID}', 9301, 'eat', 'bid-list', '{}', '2026-12-13T10:50:30Z', 200, '${"c".repeat(64)}');
    insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id) overriding system value
    values ${rowsOf(({ id }) => `(${id}, 'eat', 'external-${id}')`)};
    insert into ingest.normalized_record (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
    overriding system value values ${rowsOf(({ id }) => `(${id + 9000}, ${OBSERVATION_ID}, 'auction.v1', 'external-${id}', '{}', 'eat-v1', '2026-12-13T10:50:40Z')`)};
    insert into core.auction_revision (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no, source_status,
      title, announced_at, deadline_at, opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed, source_category_label)
    overriding system value values ${rowsOf(({ id, status }) => `(${id + 9100}, ${id}, ${id + 9000}, ${OBSERVATION_ID}, '${id.toString(16).padStart(64, "0")}',
      'E261210-${id}-0', '${status}', '급식 식재료 구매 ${id}', '2026-12-10T00:00:00Z', null, '2026-12-14T01:00:00Z', 6924920.00, null, 'KRW', null, null, false, '가금류')`)};
    insert into ingest.source_release (source_release_id, source, release_name, status, as_of) values ('${RELEASE_ID}', 'eat', 'eat-today', 'planned', '2026-12-14T00:00:00Z');
  `);
}

async function seedRegions(owner: TestSql): Promise<void> {
  const scheme = (namespace: string) => `(select code_scheme_id from core.code_scheme where namespace = '${namespace}')`;
  const sigungu = scheme("eat:auction-location-sigungu");
  const parent = (from: number, to: number, validFrom: string) => `(${from}, ${to}, 'parent', '${validFrom}', ${OBSERVATION_ID}, 'reviewed')`;
  await owner.unsafe(`
    insert into core.code_scheme (namespace, owner, version_policy, valid_time_policy)
    values ('eat:auction-location-sido', 'eat', 'immutable', 'open'), ('eat:auction-location-sigungu', 'eat', 'immutable', 'open'),
           ('svg-maps:south-korea-sido', 'svg-maps', 'immutable', 'open')
    on conflict (namespace) do nothing;
    insert into core.code_value (code_value_id, code_scheme_id, code, active) overriding system value
    values (${REGION.gyeongnam}, ${scheme("eat:auction-location-sido")}, '48', true), (${REGION.busan}, ${scheme("eat:auction-location-sido")}, '26', true),
           (${REGION.gimhae}, ${sigungu}, '653', true), (${REGION.changwon}, ${sigungu}, '651', true), (${REGION.retired}, ${sigungu}, '650', false),
           (${REGION.busanjin}, ${sigungu}, '605', true), (9201, ${scheme("svg-maps:south-korea-sido")}, 'south-gyeongsang', true);
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (${REGION.gyeongnam}, '경남', 'und', '2026-12-13T10:50:30Z', ${OBSERVATION_ID}), (${REGION.busan}, '부산', 'und', '2026-12-13T10:50:30Z', ${OBSERVATION_ID}),
           (${REGION.gimhae}, '김해시', 'und', '2026-12-13T10:50:30Z', ${OBSERVATION_ID}), (${REGION.changwon}, '창원시', 'und', '2026-12-13T10:50:30Z', ${OBSERVATION_ID}),
           (${REGION.busanjin}, '부산진구', 'und', '2026-12-13T10:50:30Z', ${OBSERVATION_ID});
    -- 김해의 부모 관계는 두 번 관측했고, 창원은 부산에서 경남으로 옮긴 것으로 심었다. 부산 관계는 원천이 시작일을 주지 않아 관측 시각이
    -- 들어간 것이라 시작일이 더 늦다. 타일은 지금 시도에 하나씩이어야 한다.
    insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
    values ${[
    parent(REGION.gimhae, REGION.gyeongnam, "2012-06-30T15:00:00Z"),
    parent(REGION.gimhae, REGION.gyeongnam, "2020-06-30T15:00:00Z"),
    parent(REGION.changwon, REGION.busan, "2026-09-18T03:12:45Z"),
    parent(REGION.changwon, REGION.gyeongnam, "2020-06-30T15:00:00Z"),
    parent(REGION.retired, REGION.gyeongnam, "2012-06-30T15:00:00Z"),
    parent(REGION.busanjin, REGION.busan, "2012-06-30T15:00:00Z"),
  ].join(", ")},
           (${REGION.gyeongnam}, 9201, 'exact', '2012-06-30T15:00:00Z', ${OBSERVATION_ID}, 'reviewed');
  `);
}

async function startBuild(owner: TestSql, martName: "open_auction_snapshot" | "org_round_summary"): Promise<string> {
  const [build] = await owner<{ build_id: string }[]>`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
    values (${martName}, ${RELEASE_ID}::uuid, 'mart-r1', ${"a".repeat(40)}, 'eat:auction-location-sigungu', 'building', '2026-12-14T01:05:00Z', '2026-12-14T01:05:00Z')
    returning build_id::text`;
  if (build === undefined) throw new Error("build를 만들지 못했다");
  return build.build_id;
}

/** 활성으로 바꾸기 전의 build 둘을 심는다. 활성 build의 행은 바꿀 수 없다. */
export async function seedNationalBoard(owner: TestSql): Promise<{ readonly notices: string; readonly results: string }> {
  await seedSource(owner);
  await seedRegions(owner);
  const notices = await startBuild(owner, "open_auction_snapshot");
  const results = await startBuild(owner, "org_round_summary");
  const snapshot = (row: NoticeSeed, observedAt: string) => owner`
    insert into mart.open_auction_snapshot
      (build_id, auction_attempt_id, observed_at, observation_id, organization_id, organization_label, closes_at, terms_revision_id, title,
       base_amount, currency, region_sido_code_value_id, region_sigungu_code_value_id, first_visible_at, item_label)
    values (${notices}::bigint, ${row.id}, ${observedAt}::timestamptz, ${OBSERVATION_ID}, 41, '가나초등학교', '2026-12-16T01:00:00Z', ${row.id + 9100},
      ${`새 공고 ${row.id}`}, '1000000.00', 'KRW', ${row.sido}, ${row.sigungu}, ${row.arrivedAt}::timestamptz, '축산물')`;
  // 701은 앞 관측에서 부산진구였다가 가장 나중 관측에서 김해시가 됐다. 한 번만, 나중 지역으로 세야 한다.
  await snapshot({ ...NOTICES[0]!, sido: REGION.busan, sigungu: REGION.busanjin }, "2026-12-14T01:05:00Z");
  for (const notice of NOTICES) await snapshot(notice, "2026-12-14T01:05:01Z");
  for (const round of ROUNDS) {
    await owner`
      insert into mart.org_round_summary
        (build_id, auction_attempt_id, auction_revision_id, organization_id, announced_at, opened_at, floor_rate, base_amount, currency,
         awarded_bid_rate, list_count, winner_supplier_party_id, lineage_status, region_sido_code_value_id, region_sigungu_code_value_id,
         result_visible_at, quarantine_reason)
      values (${results}::bigint, ${round.id}, ${round.id + 9100}, 41, '2026-12-10T00:00:00Z', ${round.openedAt}::timestamptz, 90.000, 6924920.00, 'KRW',
        ${round.listCount === null ? null : "90.0520"}, ${round.listCount}, ${round.listCount === null ? null : 77}, 'observed',
        ${round.sido}, ${round.sigungu}, ${round.arrivedAt}::timestamptz, ${round.quarantine ?? null})`;
  }
  return { notices, results };
}

export async function activateBuild(owner: TestSql, buildId: string): Promise<void> {
  await owner`update mart.build set status = 'verified', computed_at = '2026-12-14T01:05:05Z', row_count = 1 where build_id = ${buildId}::bigint`;
  await owner`update mart.build set status = 'active', activated_at = '2026-12-14T01:05:10Z' where build_id = ${buildId}::bigint`;
}
