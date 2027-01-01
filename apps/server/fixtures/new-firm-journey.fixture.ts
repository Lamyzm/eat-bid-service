/**
 * @module 책임: 새 업체 한 바퀴 e2e(#530)가 실제 migration DB 위에서 쓸 결정적 공고·투찰 seed와 그 좌표(번호·공고번호)를 빌려준다.
 *
 * 업체 셋이 한 공고에서 서로 다른 값을 받도록 만든다(ADR 0156 결정 2). 기록 많은 업체는 직전 달에 하한 90% 회차 75건(맞춤 문턱 70 위)을 넣었고
 * 하한 90% 열린 공고 하나에 K2 값 목록이 있으며, 기록 적은 업체는 5건만 넣어 K2가 없고, 기록 없는 업체의 번호는 원본에 없다. K2가 없는 두 업체는 기록
 * 많은 업체의 목록에서 다음 값을 받는다. 세 업체 모두 같은 참가제한지역(김해)의 열린 공고를 받는다 — 앞의 둘은
 * 지난 투찰의 지역으로, 마지막은 운영자가 정한 지역으로. 시각은 harness가 고정한 기준 시각에서 계산하므로 언제 돌려도 같은 값이
 * 나온다. 번호는 모두 검증번호만 맞춘 합성 번호다(실제 업체 번호가 아니다).
 */
import { Temporal } from "@eatbid/domain";

/** 계정 fixture(`account.fixture.ts`)가 이미 만든 사업자번호 체계다. 같은 체계를 두 번 만들 수 없어 그 id를 쓴다. */
const BUSINESS_NUMBER_SCHEME_ID = 9007199254740993n;

export const JOURNEY_FIRMS = {
  /** 직전 달 하한 90% 회차 75건. 하한 90% 공고에 자기 K2 값을 받는다. */
  many: { businessNumber: "9000000108", supplierPartyId: 8_401n, rounds: 75 },
  /** 직전 달 5건. 맞춤 문턱 아래라 K2가 없어 같은 공고의 목록에서 둘째 값을 받는다. */
  few: { businessNumber: "9000000113", supplierPartyId: 8_402n, rounds: 5 },
  /** 원본에 없는 번호. 운영자가 지역을 정해야 넣을 공고가 열린다(#482). */
  none: { businessNumber: "9000000127" },
} as const;

/**
 * 기록 많은 업체가 하한 90% 공고(`floor90`)에 받는 K2 배수(만분율)와 그 값 목록이다. 90% × 0.9930 = 기초금액 대비 89.370%다. 뒤의 두 값은 K2가 없는
 * 두 업체가 넣은 횟수 순서로 받는다(0.9960 → 89.640%, 0.9900 → 89.100%). 값 작업이 쓰는 줄에는 늘 목록이 있고, 목록이 없는 줄은 `계산 전`이다.
 */
export const JOURNEY_LEARNED = {
  ticketMultiples: [9_930, 9_960, 9_900, ...Array.from({ length: 17 }, (_, index) => 9_970 + index * 10)],
  percents: { many: "89.370%", few: "89.640%", none: "89.100%" },
} as const;

/** 운영자가 기록 없는 업체에 정할 참가제한지역이다. 기록 있는 두 업체의 지난 투찰 지역과 같다. */
export const JOURNEY_AREA_CODE_VALUE_ID = 8_200n;

/** 열린 공고 셋이다. 확장은 공고번호로 묻고, 가짜 eaT의 기초금액 기본값(3,960,000원)과 같아야 두 화면이 같은 공고라고 본다. */
export const JOURNEY_AUCTIONS = {
  floor90: { attemptId: 830_001, bidNo: "E261211-830001-0", organization: "김해한빛초등학교", floorRate: "90.000", baseAmount: "3960000.00" },
  floor88: { attemptId: 830_002, bidNo: "E261211-830002-0", organization: "김해푸른중학교", floorRate: "88.000", baseAmount: "3960000.00" },
  /** 기초금액을 아직 관측하지 못한 하한 90% 공고다. 어느 업체도 값을 받지 못하고 `계산 전`이어야 한다. */
  floor90NoBase: { attemptId: 830_003, bidNo: "E261211-830003-0", organization: "김해새솔고등학교", floorRate: "90.000", baseAmount: null },
} as const;

const AREA_SCHEME_ID = 8_100;
const STATUS_SCHEME_ID = 8_101;
const ACCOUNT_SCHEME_ID = 8_102;
const ITEM_SCHEME_ID = 8_103;
const STATUS_CODE_VALUE_ID = 8_210;
/** 경남 전체다. 자리로 고를 지역은 시도 묶음에서 나오므로 묶음의 이름인 이 코드가 없으면 김해시도 자리로 고를 수 없다(ADR 0152 결정 4). */
const WHOLE_SIDO_CODE_VALUE_ID = 8_211;
/** 계정을 넣을 자리의 품목이다. 운영에서는 마이그레이션 실행이 심는 코드다. 값은 자리의 품목을 보지 않는다(ADR 0156 결정 1). */
const ITEM_CODE_VALUE_ID = 8_212;
export const JOURNEY_SEAT_ITEM = "육류";
const ORGANIZATION_ID = 8_300;
const RIVALS = [8_411, 8_412, 8_413, 8_414, 8_415];
const RUN_ID = "00000000-0000-4000-8000-000000000530";
const RELEASE_ID = "00000000-0000-4000-8000-000000000531";
const REQUEST_UNIT_ID = 8_701;
const OBSERVATION_ID = 8_801;
const BUILD_ID = 8_901;
const BLOB = "5".repeat(64);
const LEARNED_MODEL_BUILD_ID = 8_902;
const LEARNED_VALUE_BUILD_ID = 8_903;
/** 모형 가중치 자리의 바이트("npz")와 그 sha256이다. 판(앞 12자리)은 이 sha에서 나온다. */
const LEARNED_WEIGHTS = String.raw`\x6e707a`;
const LEARNED_WEIGHTS_SHA256 = "207040fa141238a4f7268fe56968eb205c799bd18b71ff34169713e15f1a00c2";
/** 업체(우리 둘·경쟁 다섯)마다 원본 계정 하나다. 계정 id는 업체 id + 200, 계정 코드 값 id는 + 300이다. */
const SUPPLIERS = [Number(JOURNEY_FIRMS.many.supplierPartyId), Number(JOURNEY_FIRMS.few.supplierPartyId), ...RIVALS];
const PAST_BASE = { many: 810_000, few: 820_000 } as const;

const KST = "Asia/Seoul";
const revisionOf = (attemptId: number) => attemptId + 1_000_000;
const recordOf = (attemptId: number) => attemptId + 2_000_000;
const digest = (attemptId: number) => attemptId.toString(16).padStart(64, "0");

/**
 * 직전 KST 달의 첫날 0시와 이번 달 첫날 0시다. 맞춤 창은 이번 달을 빼고 석 달이라 직전 달에 둔 회차는 기준 시각이 달 어디에 있든
 * 창 안이다. 지난 12개월 투찰 지역(#419)도 같은 회차를 본다.
 */
function previousMonthStart(now: Temporal.Instant): Temporal.ZonedDateTime {
  const today = now.toZonedDateTimeISO(KST);
  return today.with({ day: 1 }).startOfDay().subtract({ months: 1 });
}

/** 내일 KST 10시다. 넣을 공고는 내일 마감부터 보이므로(오늘 마감은 넣는 날이 지났다) 늘 목록 첫 날이 된다. */
function tomorrowTenKst(now: Temporal.Instant): Temporal.Instant {
  return now.toZonedDateTimeISO(KST).startOfDay().add({ days: 1, hours: 10 }).toInstant();
}

function pastRoundsSql(firm: "many" | "few", start: Temporal.ZonedDateTime): string {
  const base = PAST_BASE[firm];
  const own = Number(JOURNEY_FIRMS[firm].supplierPartyId);
  const count = JOURNEY_FIRMS[firm].rounds;
  // 회차 n은 직전 달 첫날 0시에서 n×6시간 뒤에 개찰한다. 75건이 19일 안에 들어 달을 넘지 않는다.
  const startText = start.toInstant().toString();
  return `
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id)
  overriding system value
  select ${base} + n, 'eat', 'journey-${firm}-' || n from generate_series(1, ${count}) as n;
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  select ${recordOf(base)} + n, ${OBSERVATION_ID}, 'auction.v5', 'journey-${firm}-' || n, '{}', 'eat-v5', '${startText}'::timestamptz
    from generate_series(1, ${count}) as n;
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no,
     source_status, title, announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency,
     roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  select ${revisionOf(base)} + n, ${base} + n, ${recordOf(base)} + n, ${OBSERVATION_ID},
         lpad(to_hex(${base} + n), 64, '0'), null, 'CLOSED', '급식 식재료 구매',
         '${startText}'::timestamptz + make_interval(hours => n * 6 - 48),
         '${startText}'::timestamptz + make_interval(hours => n * 6 - 1),
         '${startText}'::timestamptz + make_interval(hours => n * 6),
         1000000.00,
         -- 예정가격은 기초금액의 98~102%다. 추첨 장치 밖(±3.1%)이면 맞춤이 그 회차를 버린다.
         1000000.00 * (0.98 + (n % 5) * 0.01), 90.000, 'KRW', 6, 6, true
    from generate_series(1, ${count}) as n;
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  select ${revisionOf(base)} + n, ${JOURNEY_AREA_CODE_VALUE_ID}, 'eligibility_area' from generate_series(1, ${count}) as n;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id,
     submitted_at, amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observation_id)
  select ${revisionOf(base)} + n, ${base} + n, '${startText}'::timestamptz + make_interval(hours => n * 6), slot,
         party + 200, party, null, 900000.00, 900000.00, 'KRW',
         -- 경쟁 투찰률은 회차와 자리로 돌린 88.0~91.9다. 우리 업체는 늘 90.400이다.
         case when slot = 0 then 90.400 else 88.0 + ((n * 7 + slot * 13) % 40) / 10.0 end,
         null, ${STATUS_CODE_VALUE_ID}, ${OBSERVATION_ID}
    from generate_series(1, ${count}) as n
    cross join lateral (values (0, ${own}), ${RIVALS.map((rival, index) => `(${index + 1}, ${rival})`).join(", ")}) as roster(slot, party);
`;
}

function openAuctionsSql(now: Temporal.Instant): string {
  const closes = tomorrowTenKst(now).toString();
  const observed = now.subtract({ hours: 1 }).toString();
  const auctions = Object.values(JOURNEY_AUCTIONS);
  const money = (amount: string | null) => (amount === null ? "null" : amount);
  return `
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id)
  overriding system value
  values ${auctions.map((auction) => `(${auction.attemptId}, 'eat', 'journey-open-${auction.attemptId}')`).join(", ")};
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  values ${auctions.map((auction) => `(${recordOf(auction.attemptId)}, ${OBSERVATION_ID}, 'auction.v5',
    'journey-open-${auction.attemptId}', '{}', 'eat-v5', '${observed}')`).join(", ")};
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id, content_sha256, display_bid_no,
     source_status, title, announced_at, deadline_at, opened_at, base_amount, planned_amount, floor_rate, currency,
     roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  values ${auctions.map((auction) => `(${revisionOf(auction.attemptId)}, ${auction.attemptId}, ${recordOf(auction.attemptId)},
    ${OBSERVATION_ID}, '${digest(auction.attemptId)}', '${auction.bidNo}', 'OPEN', '급식 식재료 구매', '${observed}', '${closes}',
    null, ${money(auction.baseAmount)}, null, ${auction.floorRate}, 'KRW', null, null, false)`).join(", ")};
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values ${auctions.map((auction) => `(${revisionOf(auction.attemptId)}, ${JOURNEY_AREA_CODE_VALUE_ID}, 'eligibility_area')`).join(", ")};
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE_ID}', 'eat', 'eat-journey', 'planned', '${observed}');
  insert into mart.build
    (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (${BUILD_ID}, 'open_auction_snapshot', '${RELEASE_ID}', 'mart-journey', '${"a".repeat(40)}',
    'eat:auction-location-sigungu', 'building', '${observed}', '${observed}');
  insert into mart.open_auction_snapshot
    (build_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count, source_last_changed_at,
     closes_at, base_amount, currency, item_label, floor_rate, display_bid_no, region_sido_code_value_id,
     region_sigungu_code_value_id, organization_label, terms_revision_id, source_status_label)
  values ${auctions.map((auction) => `(${BUILD_ID}, ${auction.attemptId}, '${observed}', ${OBSERVATION_ID}, ${ORGANIZATION_ID},
    8, null, '${closes}', ${money(auction.baseAmount)}, 'KRW', '축산', ${auction.floorRate}, '${auction.bidNo}', null, null,
    '${auction.organization}', ${revisionOf(auction.attemptId)}, '진행중')`).join(", ")};
  update mart.build set status = 'verified', computed_at = '${observed}', row_count = ${auctions.length} where build_id = ${BUILD_ID};
  update mart.build set status = 'active', activated_at = '${observed}' where build_id = ${BUILD_ID};
`;
}

/**
 * 학습 맞춤 모형 build 하나와 값 build 하나다. 값 줄은 기록 많은 업체 × `floor90` 공고 하나이고 그 공고의 최신 개정본을 쓴 값이라
 * 입력 열 비교 없이 그대로 나간다.
 */
function learnedPickSql(now: Temporal.Instant): string {
  const at = now.subtract({ hours: 2 }).toString();
  const month = now.toZonedDateTimeISO(KST).toPlainDate().with({ day: 1 });
  const months = (back: number) => month.subtract({ months: back }).toString();
  const floor90 = JOURNEY_AUCTIONS.floor90.attemptId;
  return `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
  overriding system value
  values (${LEARNED_MODEL_BUILD_ID}, 'learned_pick_model', '${RELEASE_ID}', 'learned-pick-1', '${"e".repeat(40)}', 'building', '${at}', '${at}'),
         (${LEARNED_VALUE_BUILD_ID}, 'learned_pick_value', '${RELEASE_ID}', 'learned-pick-1', '${"e".repeat(40)}', 'building', '${at}', '${at}');
  insert into mart.learned_pick_model
    (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by, research_freeze_sha256, research_code_hash,
     train_from_month_kst, train_to_month_kst, validation_month_kst, validation_b0_ratio, lambda_value, chosen_step,
     train_unit_count, past_round_count, memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
  values (${LEARNED_MODEL_BUILD_ID}, '${month.toString()}', '${LEARNED_WEIGHTS}'::bytea, 'npz-v1', '${LEARNED_WEIGHTS_SHA256}',
      'research-freeze', '${"5".repeat(64)}', 'c31b5654dfefd367', '${months(36)}', '${months(2)}', '${months(1)}', 1.047613,
      1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
  insert into mart.learned_pick_value
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, multiple_ten_thousandths, ticket_multiples,
     expected_position_wins, memory_round_count, model_build_id, computed_in_build_id)
  values (${LEARNED_VALUE_BUILD_ID}, ${JOURNEY_FIRMS.many.supplierPartyId}, ${floor90}, ${revisionOf(floor90)},
      ${JOURNEY_LEARNED.ticketMultiples[0]}, array[${JOURNEY_LEARNED.ticketMultiples.join(", ")}]::smallint[],
      0.5, ${JOURNEY_FIRMS.many.rounds}, ${LEARNED_MODEL_BUILD_ID}, ${LEARNED_VALUE_BUILD_ID});
  update mart.build set status = 'verified', computed_at = '${at}', row_count = 1
   where build_id in (${LEARNED_MODEL_BUILD_ID}, ${LEARNED_VALUE_BUILD_ID});
  update mart.build set status = 'active', activated_at = '${at}'
   where build_id in (${LEARNED_MODEL_BUILD_ID}, ${LEARNED_VALUE_BUILD_ID});
`;
}

/** 기준 시각에서 만든 seed SQL이다. 계정 fixture의 seed 뒤에 owner 연결로 한 번 실행한다. */
export function newFirmJourneySeed(now: Temporal.Instant): string {
  const start = previousMonthStart(now);
  const startText = start.toInstant().toString();
  return `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (${AREA_SCHEME_ID}, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
         (${STATUS_SCHEME_ID}, 'eat:bid-status', 'aT', 'source-managed', 'effective-dated'),
         (${ACCOUNT_SCHEME_ID}, 'eat:supplier-account', 'aT', 'source-managed', 'effective-dated'),
         (${ITEM_SCHEME_ID}, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${JOURNEY_AREA_CODE_VALUE_ID}, ${AREA_SCHEME_ID}, '15653'),
         (${WHOLE_SIDO_CODE_VALUE_ID}, ${AREA_SCHEME_ID}, '15000'),
         (${ITEM_CODE_VALUE_ID}, ${ITEM_SCHEME_ID}, '${JOURNEY_SEAT_ITEM}'),
         (${STATUS_CODE_VALUE_ID}, ${STATUS_SCHEME_ID}, '005'),
         (8501, ${BUSINESS_NUMBER_SCHEME_ID}, '${JOURNEY_FIRMS.many.businessNumber}'),
         (8502, ${BUSINESS_NUMBER_SCHEME_ID}, '${JOURNEY_FIRMS.few.businessNumber}'),
         ${SUPPLIERS.map((party) => `(${party + 300}, ${ACCOUNT_SCHEME_ID}, 'JOURNEY-${party}')`).join(", ")};
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id)
  overriding system value
  values (${JOURNEY_FIRMS.many.supplierPartyId}, 'company', 8501), (${JOURNEY_FIRMS.few.supplierPartyId}, 'company', 8502);
  insert into core.supplier_party (supplier_party_id, type, canonical_name)
  overriding system value
  values ${RIVALS.map((party) => `(${party}, 'company', null)`).join(", ")};
  insert into core.organization (organization_id, type, canonical_name)
  overriding system value values (${ORGANIZATION_ID}, 'school', null);
  insert into ingest.run
    (run_id, mode, status, build_sha, parser_version, started_at, ended_at, failure_category, expected_count, captured_count,
     published_count)
  values ('${RUN_ID}', 'capture', 'published', '${"a".repeat(64)}', 'eat-v5', '${startText}', '${startText}', null, 1, 1, 1);
  insert into ingest.request_unit
    (request_unit_id, run_id, source, endpoint, request_params, request_params_hash, expected_count, observed_count, status)
  overriding system value
  values (${REQUEST_UNIT_ID}, '${RUN_ID}', 'eat', 'bid-detail', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
  insert into ingest.raw_blob (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
  values ('${BLOB}', 'raw/eat/bid-detail/${BLOB}.xml.gz', 10, 'application/xml', 'gzip', '${startText}');
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
  overriding system value
  values (${OBSERVATION_ID}, '${RUN_ID}', ${REQUEST_UNIT_ID}, 'eat', 'bid-detail', '{}', '${startText}', 200, '${BLOB}');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
  values (${JOURNEY_AREA_CODE_VALUE_ID}, '경남/김해시', 'ko', '${startText}', ${OBSERVATION_ID}),
         (${WHOLE_SIDO_CODE_VALUE_ID}, '경남/전체', 'ko', '${startText}', ${OBSERVATION_ID});
  insert into core.source_supplier_account
    (source_supplier_account_id, supplier_party_id, source_system, account_code_value_id, observation_id)
  overriding system value
  values ${SUPPLIERS.map((party) => `(${party + 200}, ${party}, 'eat', ${party + 300}, ${OBSERVATION_ID})`).join(", ")};
  ${pastRoundsSql("many", start)}
  ${pastRoundsSql("few", start)}
  ${openAuctionsSql(now)}
  ${learnedPickSql(now)}
`;
}
