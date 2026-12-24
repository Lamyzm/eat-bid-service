/**
 * @module 책임: 넣을 공고 칩·막대 수(facets) 통합 검사가 쓰는 일회용 PostgreSQL과, 하한율·게시 종류·마감 날과 시·오늘 올라온·참가제한지역·품목이
 * 서로 엇갈리는 열린 공고 seed를 빌려준다(#1246).
 *
 * 공고마다 칸을 일부러 엇갈리게 둔다 — 칩 하나를 누른 목록 수가 그 칩의 수와 같은지 보려면 다른 칸의 거름이 실제로 행을 덜어 내야 한다. 하한율·
 * 마감·참가제한지역·품목을 관측하지 못한 공고도 하나씩 둔다(AGENTS 3).
 */
import { disposableDatabase } from "./disposable-database.fixture";

/** KST 2026-12-23 10:00이다. */
export const FACETS_NOW = "2026-12-23T01:00:00Z";
export const FACETS_TODAY = "2026-12-23";

export const GYEONGNAM_ALL = 9_100n;
export const GIMHAE = 9_101n;
export const CHANGWON = 9_102n;
export const GYEONGBUK_ALL = 9_200n;
export const POHANG = 9_201n;
/** 같은 시도의 `전체` 코드가 없는 지역이다. 시도 전체를 더한 수가 그 지역 수 그대로인지 본다(#1334). */
export const NO_WHOLE_AREA = 9_600n;

const AREA_SCHEME = 21;
const SHAPE_SCHEME = 22;
const CHANGE_SCHEME = 23;
const ITEM_SCHEME = 24;
const SOUTH_GYEONGSANG_SHAPE = 9_300;
const REBID = 9_401;
const AMENDED = 9_402;
const OTHER_CHANGE = 9_403;

const ITEMS = ["육류", "가금류", "농산물", "수산물", "가공식품", "김치류", "곡류", "우유류"] as const;
const itemId = (item: (typeof ITEMS)[number]) => 9_500 + ITEMS.indexOf(item);

interface Seeded {
  readonly id: number;
  readonly floor: "90.000" | "88.000" | null;
  readonly change: number | null;
  readonly closesAt: string | null;
  readonly announcedAt: string | null;
  readonly areas: readonly bigint[];
  readonly items: string | null;
  readonly title: string;
  readonly status?: string;
}

/**
 * 1·2·4·7은 오늘(12-23) 마감이고 11시에 둘, 14시에 둘이다. 3은 내일, 6은 26일, 5는 마감 미관측이다. 8은 이미 마감, 9는 취소라 어디에도 세지
 * 않는다. 오늘 올라온 공고는 1·3·7이다. 2와 6은 지역이 둘이라 지역마다 한 번씩, 시도마다 한 번만 센다.
 */
export const FACET_AUCTIONS: readonly Seeded[] = [
  { id: 8001, floor: "90.000", change: null, closesAt: "2026-12-23T02:00:00Z", announcedAt: "2026-12-23T00:00:00Z", areas: [GIMHAE], items: "육류", title: "급식 육류 구매" },
  { id: 8002, floor: "90.000", change: REBID, closesAt: "2026-12-23T05:00:00Z", announcedAt: "2026-12-22T00:00:00Z", areas: [GIMHAE, GYEONGNAM_ALL], items: "육류 , 가금류", title: "급식 가금류 재공고" },
  { id: 8003, floor: "88.000", change: null, closesAt: "2026-12-24T01:00:00Z", announcedAt: "2026-12-23T00:30:00Z", areas: [CHANGWON, NO_WHOLE_AREA], items: "농산물", title: "농산물 구매" },
  { id: 8004, floor: null, change: AMENDED, closesAt: "2026-12-23T02:30:00Z", announcedAt: null, areas: [], items: null, title: "식재료 변경공고" },
  { id: 8005, floor: "90.000", change: null, closesAt: null, announcedAt: "2026-12-20T00:00:00Z", areas: [POHANG], items: "수산물", title: "수산물 구매" },
  { id: 8006, floor: "88.000", change: REBID, closesAt: "2026-12-26T06:00:00Z", announcedAt: "2026-12-21T00:00:00Z", areas: [GYEONGBUK_ALL, POHANG], items: "가공식품", title: "가공식품 재입찰" },
  { id: 8007, floor: "90.000", change: OTHER_CHANGE, closesAt: "2026-12-23T05:30:00Z", announcedAt: "2026-12-23T00:10:00Z", areas: [], items: "육류", title: "급식 육류" },
  { id: 8008, floor: "90.000", change: null, closesAt: "2026-12-22T00:00:00Z", announcedAt: "2026-12-20T00:00:00Z", areas: [GIMHAE], items: "육류", title: "급식 육류 지난 공고" },
  { id: 8009, floor: "90.000", change: null, closesAt: "2026-12-24T05:00:00Z", announcedAt: "2026-12-23T00:00:00Z", areas: [GIMHAE], items: "육류", title: "급식 육류 취소분", status: "공고취소" },
];

/** 열린 공고(마감 전·취소 아님)다. 거름이 하나도 없을 때 목록 수다. */
export const OPEN_FACET_IDS = [8001n, 8002n, 8003n, 8004n, 8005n, 8006n, 8007n];

const RUN_ID = "00000000-0000-0000-0000-000000001246";
const RELEASE_ID = "00000000-0000-0000-0000-000000002246";
const BLOB = "e".repeat(64);
const OBSERVATION_ID = 31_246;
const BUILD_ID = 61_246;

const revisionOf = (id: number) => id + 500_000;
const recordOf = (id: number) => id + 700_000;
const digest = (id: number) => id.toString(16).padStart(64, "0");
const text = (value: string | null) => (value === null ? "null" : `'${value}'`);
/** 개찰 예정 시각은 마감 세 시간 뒤다. 마감을 모르면 개찰도 모른다. */
const opensAtOf = (closesAt: string | null) =>
  closesAt === null ? null : new Date(Date.parse(closesAt) + 3 * 3_600_000).toISOString().replace(".000Z", "Z");

/** 8001의 개찰 예정 시각이다(마감 02:00 + 세 시간). */
export const OPENS_AT_8001 = "2026-12-23T05:00:00Z";

const areaLinks = FACET_AUCTIONS
  .flatMap((auction) => auction.areas.map((area) => `(${revisionOf(auction.id)}, ${area}, 'eligibility_area')`))
  .join(",\n         ");

/** `beforeActivation`은 build가 `building`일 때 도는 SQL이다 — 활성 build의 줄은 DB가 쓰기를 거부하므로 표본을 더 얹을 자리가 여기뿐이다. */
const openAuctionFacetsSeed = (beforeActivation = "") => `
  insert into core.organization (organization_id, type, canonical_name)
  overriding system value values (41, 'school', '가나 학교');
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (${AREA_SCHEME}, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
         (${SHAPE_SCHEME}, 'svg-maps:south-korea-sido', 'eatbid', 'product-managed', 'open'),
         (${CHANGE_SCHEME}, 'eat:announcement-change-kind', 'eat', 'immutable', 'open'),
         (${ITEM_SCHEME}, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM_ALL}, ${AREA_SCHEME}, '15000'),
         (${GIMHAE}, ${AREA_SCHEME}, '15653'),
         (${CHANGWON}, ${AREA_SCHEME}, '15714'),
         (${GYEONGBUK_ALL}, ${AREA_SCHEME}, '14000'),
         (${POHANG}, ${AREA_SCHEME}, '14111'),
         (${NO_WHOLE_AREA}, ${AREA_SCHEME}, '77110'),
         (${SOUTH_GYEONGSANG_SHAPE}, ${SHAPE_SCHEME}, 'south-gyeongsang'),
         (${REBID}, ${CHANGE_SCHEME}, '003'),
         (${AMENDED}, ${CHANGE_SCHEME}, '001'),
         (${OTHER_CHANGE}, ${CHANGE_SCHEME}, '002'),
         ${ITEMS.map((item) => `(${itemId(item)}, ${ITEM_SCHEME}, '${item}')`).join(", ")};
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id)
  overriding system value
  values ${FACET_AUCTIONS.map((auction) => `(${auction.id}, 'eat', 'external-${auction.id}')`).join(", ")};
  insert into ingest.run
    (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
     failure_category, expected_count, captured_count, published_count)
  values ('${RUN_ID}', 'capture', 'published', '${"a".repeat(64)}', 'eat-v2',
    '2026-12-22T00:00:00Z', '2026-12-22T00:01:00Z', null, 1, 1, 1);
  insert into ingest.request_unit
    (request_unit_id, run_id, source, endpoint, request_params, request_params_hash,
     expected_count, observed_count, status)
  overriding system value
  values (31246, '${RUN_ID}', 'eat', 'bid-list', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
  insert into ingest.raw_blob
    (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
  values ('${BLOB}', 'raw/eat/bid-list/${BLOB}.xml.gz', 10, 'application/xml', 'gzip', '2026-12-22T00:00:30Z');
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params,
     fetched_at, http_status, content_sha256)
  overriding system value
  values (${OBSERVATION_ID}, '${RUN_ID}', 31246, 'eat', 'bid-list', '{}', '2026-12-23T00:40:00Z', 200, '${BLOB}');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
  values (${GYEONGNAM_ALL}, '경남/전체', 'ko', '2026-12-22T00:00:30Z', ${OBSERVATION_ID}),
         (${GIMHAE}, '경남/김해시', 'ko', '2026-12-22T00:00:30Z', ${OBSERVATION_ID}),
         (${CHANGWON}, '경남/창원시', 'ko', '2026-12-22T00:00:30Z', ${OBSERVATION_ID}),
         (${GYEONGBUK_ALL}, '경북/전체', 'ko', '2026-12-22T00:00:30Z', ${OBSERVATION_ID}),
         (${POHANG}, '경북/포항시', 'ko', '2026-12-22T00:00:30Z', ${OBSERVATION_ID});
  insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
  values (${GYEONGNAM_ALL}, ${SOUTH_GYEONGSANG_SHAPE}, 'exact', '2026-12-01T00:00:00Z', ${OBSERVATION_ID}, 'reviewed');
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload,
     parser_version, normalized_at)
  overriding system value
  values ${FACET_AUCTIONS
    .map((auction) => `(${recordOf(auction.id)}, ${OBSERVATION_ID}, 'auction.v2', 'external-${auction.id}', '{}', 'eat-v2', '2026-12-22T00:00:40Z')`)
    .join(",\n         ")};
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id,
     content_sha256, display_bid_no, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  values ${FACET_AUCTIONS
    .map((auction) => `(${revisionOf(auction.id)}, ${auction.id}, ${recordOf(auction.id)}, ${OBSERVATION_ID}, '${digest(auction.id)}',
      null, 'OPEN', '${auction.title}', ${text(auction.announcedAt)}, ${text(auction.closesAt)}, ${text(opensAtOf(auction.closesAt))},
      1000000.00, null, 'KRW', null, null, false)`)
    .join(",\n         ")};
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values ${areaLinks};
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE_ID}', 'eat', 'eat-2026-12-23', 'planned', '2026-12-23T00:00:00Z');
  insert into mart.build
    (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme,
     status, as_of, started_at)
  overriding system value
  values (${BUILD_ID}, 'open_auction_snapshot', '${RELEASE_ID}', 'mart-r3', '${"a".repeat(40)}',
    'eat:auction-location-sigungu', 'building', '2026-12-23T00:00:00Z', '2026-12-23T00:05:00Z');
  insert into mart.open_auction_snapshot
    (build_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count,
     source_last_changed_at, closes_at, base_amount, currency, item_label, floor_rate,
     region_sido_code_value_id, region_sigungu_code_value_id, organization_label, terms_revision_id,
     source_status_label, announced_at, title, display_bid_no, announcement_change_kind_code_value_id)
  values ${FACET_AUCTIONS
    .map((auction) => `(${BUILD_ID}, ${auction.id}, '2026-12-23T00:40:00Z', ${OBSERVATION_ID}, 41, 3, null,
      ${text(auction.closesAt)}, 1000000.00, 'KRW', ${text(auction.items)}, ${auction.floor ?? "null"}, null, null, '가나 학교',
      ${revisionOf(auction.id)}, '${auction.status ?? "진행중"}', ${text(auction.announcedAt)}, '${auction.title}', 'G2026-${auction.id}',
      ${auction.change ?? "null"})`)
    .join(",\n         ")};
  insert into mart.open_auction_snapshot_item (open_auction_snapshot_id, item_code_value_id)
  select snapshot.open_auction_snapshot_id, value.code_value_id
    from mart.open_auction_snapshot snapshot
    cross join lateral unnest(string_to_array(snapshot.item_label, ',')) as part
    join core.code_value value on value.code = btrim(part) and value.code_scheme_id = ${ITEM_SCHEME}
   where snapshot.build_id = ${BUILD_ID};
  ${beforeActivation}
  update mart.build set status = 'verified', computed_at = '2026-12-23T00:10:00Z',
    row_count = ${FACET_AUCTIONS.length} where build_id = ${BUILD_ID};
  update mart.build set status = 'active', activated_at = '2026-12-23T00:11:00Z' where build_id = ${BUILD_ID};
`;

export const openAuctionFacetsDatabase = disposableDatabase({
  task: "1246-open-auction-facets",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(openAuctionFacetsSeed()); },
});

/**
 * 읽어 낸 품목의 표본이다(ADR 0138). 8005의 eaT 품목을 지워 품목 칸이 빈 공고를 8004·8005 둘로 만들고 8004만 제목에서 읽은 것으로 둔다. 그래서 읽어 낸
 * 품목까지 보면 품목 미상은 8005 하나만 남는다.
 */
const itemReadingSeed = `
  update mart.open_auction_snapshot set item_label = null where build_id = ${BUILD_ID} and auction_attempt_id = 8005;
  delete from mart.open_auction_snapshot_item item using mart.open_auction_snapshot snapshot
   where snapshot.open_auction_snapshot_id = item.open_auction_snapshot_id
     and snapshot.build_id = ${BUILD_ID} and snapshot.auction_attempt_id = 8005;
  insert into mart.open_auction_snapshot_item_reading
    (open_auction_snapshot_id, item_code_value_id, source, certainty, word)
  select snapshot.open_auction_snapshot_id, reading.item, 'title', reading.certainty, '축산물'
    from mart.open_auction_snapshot snapshot
    cross join (values (${itemId("가금류")}, 'possible'), (${itemId("육류")}, 'named')) as reading (item, certainty)
   where snapshot.build_id = ${BUILD_ID} and snapshot.auction_attempt_id = 8004;
  insert into mart.build_item_words (build_id, words_version) values (${BUILD_ID}, 'item-words-1');
`;

export const itemReadingFacetsDatabase = disposableDatabase({
  task: "1291-item-reading-facets",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(openAuctionFacetsSeed(itemReadingSeed)); },
});
