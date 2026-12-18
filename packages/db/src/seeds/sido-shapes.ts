/**
 * @module 책임: 시도 지도 도형 값과, eaT 두 지역 체계(참가제한지역 시도 전체 코드·공고지역 시도 코드) → 도형의 검토된 대응을 근거 관측과 함께
 * 멱등하게 심는다. 두 체계는 서로 같다고 보지 않고(AGENTS 6) 체계마다 따로 선언한다.
 */
import { sql } from "drizzle-orm";
import { parseInstantText } from "@eatbid/domain";

import { AUCTION_LOCATION_SIDO_SCHEME, ELIGIBILITY_AREA_SCHEME, SIDO_SHAPE_SCHEME } from "./code-schemes.js";

/**
 * `@svg-maps/south-korea` 2.0.0의 도형 id 열일곱이다. web 자산의 `locations[].id`와 같은 문자열이며 이 목록이
 * 바뀌는 것은 web 자산의 고정 버전이 바뀔 때뿐이다.
 */
export const sidoShapeCodes = [
  "seoul",
  "busan",
  "daegu",
  "incheon",
  "gwangju",
  "daejeon",
  "ulsan",
  "sejong",
  "gyeonggi",
  "gangwon",
  "north-chungcheong",
  "south-chungcheong",
  "north-jeolla",
  "south-jeolla",
  "north-gyeongsang",
  "south-gyeongsang",
  "jeju",
] as const;

export type SidoShapeCode = (typeof sidoShapeCodes)[number];

/**
 * 도형 묶음이 그리는 열일곱 시도 경계가 성립한 날(세종특별자치시 출범, 2012-07-01 KST)이다. 도형 값과 매핑의 시작
 * 경계로 쓴다. 그 전에는 세종 칸이 충남에서 떨어져 있지 않아 이 도형으로 그리면 틀린다. 끝 경계는 두지 않는다 —
 * 경계가 바뀌면 새 자산 버전의 값이 새 시작 경계를 갖고 옛 값의 끝을 닫는다.
 */
export const SIDO_SHAPE_VALID_FROM = parseInstantText("2012-06-30T15:00:00Z");

/** `exact`는 같은 구역, `overlaps`는 한 코드가 여러 도형에 걸친다는 뜻이다(`region_mapping.py`와 같은 두 값). */
type ShapeRelation = "exact" | "overlaps";

type EligibilitySidoShapeMapping = {
  /** eaT 참가제한지역 `PDLC_CD` 중 시도 전체를 뜻하는 코드다. */
  readonly eligibilityCode: string;
  /**
   * 근거로 인정할 eaT 라벨(공백을 뺀 꼴)이다. 대응의 정체는 코드이고 라벨은 정체가 아니다 — eaT가 그 코드에
   * 이 라벨을 붙인 관측이 있을 때만 행을 만들어, 근거 없는 대응을 추측으로 심지 않는다.
   */
  readonly wholeAreaLabel: string;
  readonly shapeCode: SidoShapeCode;
  readonly relation: ShapeRelation;
};

/**
 * eaT 참가제한지역 시도 전체 코드 → 도형의 검토된 대응이다(사람이 정했으므로 `status='reviewed'`).
 *
 * eaT는 광주·전남을 셋으로 쓴다. `18000 전남광주/전체`는 2015년 공고부터 지금까지 쓰이고, `05000 광주/전체`·
 * `13000 전남/전체`는 2026-07-13~08-03에 낸 공고 380여 건에만 나타난다(운영 DB 2026-12-14 실측). 옛 코드가 새 코드로
 * 갈린 것이 아니라 같은 시기에 함께 쓰였으므로 서로를 유효기간으로 끊지 않는다. `18000`은 두 도형에 걸치므로
 * `overlaps` 두 줄이고, 화면은 그 코드의 숫자를 두 도형 어느 한쪽 몫으로 나누지 않는다.
 */
export const eligibilitySidoShapeMappings: ReadonlyArray<EligibilitySidoShapeMapping> = [
  { eligibilityCode: "01000", wholeAreaLabel: "서울/전체", shapeCode: "seoul", relation: "exact" },
  { eligibilityCode: "02000", wholeAreaLabel: "부산/전체", shapeCode: "busan", relation: "exact" },
  { eligibilityCode: "03000", wholeAreaLabel: "대구/전체", shapeCode: "daegu", relation: "exact" },
  { eligibilityCode: "04000", wholeAreaLabel: "인천/전체", shapeCode: "incheon", relation: "exact" },
  { eligibilityCode: "05000", wholeAreaLabel: "광주/전체", shapeCode: "gwangju", relation: "exact" },
  { eligibilityCode: "06000", wholeAreaLabel: "대전/전체", shapeCode: "daejeon", relation: "exact" },
  { eligibilityCode: "07000", wholeAreaLabel: "울산/전체", shapeCode: "ulsan", relation: "exact" },
  { eligibilityCode: "08000", wholeAreaLabel: "경기/전체", shapeCode: "gyeonggi", relation: "exact" },
  { eligibilityCode: "09000", wholeAreaLabel: "강원/전체", shapeCode: "gangwon", relation: "exact" },
  { eligibilityCode: "10000", wholeAreaLabel: "충북/전체", shapeCode: "north-chungcheong", relation: "exact" },
  { eligibilityCode: "11000", wholeAreaLabel: "충남/전체", shapeCode: "south-chungcheong", relation: "exact" },
  { eligibilityCode: "12000", wholeAreaLabel: "전북/전체", shapeCode: "north-jeolla", relation: "exact" },
  { eligibilityCode: "13000", wholeAreaLabel: "전남/전체", shapeCode: "south-jeolla", relation: "exact" },
  { eligibilityCode: "14000", wholeAreaLabel: "경북/전체", shapeCode: "north-gyeongsang", relation: "exact" },
  { eligibilityCode: "15000", wholeAreaLabel: "경남/전체", shapeCode: "south-gyeongsang", relation: "exact" },
  { eligibilityCode: "16000", wholeAreaLabel: "제주/전체", shapeCode: "jeju", relation: "exact" },
  { eligibilityCode: "17000", wholeAreaLabel: "세종/전체", shapeCode: "sejong", relation: "exact" },
  { eligibilityCode: "18000", wholeAreaLabel: "전남광주/전체", shapeCode: "gwangju", relation: "overlaps" },
  { eligibilityCode: "18000", wholeAreaLabel: "전남광주/전체", shapeCode: "south-jeolla", relation: "overlaps" },
];

type AuctionLocationSidoShapeMapping = {
  /** eaT 공고지역 시도 코드(`SC066`, 학교 소재지)다. 참가제한지역 코드와 숫자 꼴이 닮았어도 다른 체계다. */
  readonly sidoCode: string;
  /** 근거로 인정할 eaT 시도 이름(공백을 뺀 꼴)이다. 위 참가제한지역 선언과 같은 까닭으로 관측이 있을 때만 행을 만든다. */
  readonly sidoLabel: string;
  readonly shapeCode: SidoShapeCode;
  readonly relation: ShapeRelation;
};

/**
 * eaT 공고지역 시도 코드 → 도형의 검토된 대응이다. 오늘 수집 지도가 공고지역 시도로 칠하는데 이 대응이 없어 지도가 비었다(#1107, 운영
 * 2026-12-18: 공고지역 시도 19코드 모두 매핑 0건). 광주·전남은 참가제한지역과 같이 `5 광주`·`13 전남`·`18 전남광주`가 함께 쓰이고 `18`은 두
 * 도형에 걸친다. `0 기타`는 도형이 없어 잇지 않는다 — 지도에서 빠지고 목록에는 남는다.
 */
export const auctionLocationSidoShapeMappings: ReadonlyArray<AuctionLocationSidoShapeMapping> = [
  { sidoCode: "1", sidoLabel: "서울", shapeCode: "seoul", relation: "exact" },
  { sidoCode: "2", sidoLabel: "부산", shapeCode: "busan", relation: "exact" },
  { sidoCode: "3", sidoLabel: "대구", shapeCode: "daegu", relation: "exact" },
  { sidoCode: "4", sidoLabel: "인천", shapeCode: "incheon", relation: "exact" },
  { sidoCode: "5", sidoLabel: "광주", shapeCode: "gwangju", relation: "exact" },
  { sidoCode: "6", sidoLabel: "대전", shapeCode: "daejeon", relation: "exact" },
  { sidoCode: "7", sidoLabel: "울산", shapeCode: "ulsan", relation: "exact" },
  { sidoCode: "8", sidoLabel: "경기", shapeCode: "gyeonggi", relation: "exact" },
  { sidoCode: "9", sidoLabel: "강원", shapeCode: "gangwon", relation: "exact" },
  { sidoCode: "10", sidoLabel: "충북", shapeCode: "north-chungcheong", relation: "exact" },
  { sidoCode: "11", sidoLabel: "충남", shapeCode: "south-chungcheong", relation: "exact" },
  { sidoCode: "12", sidoLabel: "전북", shapeCode: "north-jeolla", relation: "exact" },
  { sidoCode: "13", sidoLabel: "전남", shapeCode: "south-jeolla", relation: "exact" },
  { sidoCode: "14", sidoLabel: "경북", shapeCode: "north-gyeongsang", relation: "exact" },
  { sidoCode: "15", sidoLabel: "경남", shapeCode: "south-gyeongsang", relation: "exact" },
  { sidoCode: "16", sidoLabel: "제주", shapeCode: "jeju", relation: "exact" },
  { sidoCode: "17", sidoLabel: "세종", shapeCode: "sejong", relation: "exact" },
  { sidoCode: "18", sidoLabel: "전남광주", shapeCode: "gwangju", relation: "overlaps" },
  { sidoCode: "18", sidoLabel: "전남광주", shapeCode: "south-jeolla", relation: "overlaps" },
];

/** 두 체계의 선언을 SQL 한 문장에 넘기는 꼴이다. 출발 체계 이름이 행마다 붙어 체계가 섞이지 않는다. */
const declaredMappings = [
  ...eligibilitySidoShapeMappings.map((row) => ({
    scheme: ELIGIBILITY_AREA_SCHEME,
    code: row.eligibilityCode,
    label: row.wholeAreaLabel,
    shapeCode: row.shapeCode,
    relation: row.relation,
  })),
  ...auctionLocationSidoShapeMappings.map((row) => ({
    scheme: AUCTION_LOCATION_SIDO_SCHEME,
    code: row.sidoCode,
    label: row.sidoLabel,
    shapeCode: row.shapeCode,
    relation: row.relation,
  })),
];

const REVIEWED_STATUS = "reviewed";

type SidoShapeSeedDatabase = {
  execute: (query: ReturnType<typeof sql>) => Promise<unknown>;
};

/**
 * 도형 값을 먼저, 대응을 뒤에 심는다. 둘 다 배포마다 다시 돌아도 같은 상태에 닿는다.
 *
 * 대응은 eaT 코드가 아직 관측되지 않았거나 그 코드에 위 라벨을 붙인 관측이 없으면 그 줄을 만들지 않는다 — 매핑 없음은
 * 행의 부재다(ADR 0035 결정 6). 근거는 그 라벨을 처음 관측한 observation 하나로 고정해 재실행해도 같은 행을 가리킨다.
 * 수집이 코드를 처음 들여온 뒤의 다음 배포가 빠진 줄을 채우므로 빈 DB에서 0행인 것은 실패가 아니다.
 *
 * `code_mapping`에는 유일 키가 없어 `on conflict`를 쓸 수 없다. 같은 (출발, 도착, 관계)가 이미 있으면 넣지 않는다 —
 * 사람이 뒤에 끝 경계를 닫은 줄을 시드가 다시 열지 않게 시작 경계는 비교에 넣지 않는다.
 */
export async function seedSidoShapes(db: SidoShapeSeedDatabase): Promise<void> {
  const validFrom = SIDO_SHAPE_VALID_FROM.toString();
  await db.execute(sql`
    insert into core.code_value (code_scheme_id, code, valid_from)
    select scheme.code_scheme_id, shape.code, ${validFrom}::timestamptz
      from core.code_scheme as scheme
      cross join unnest(${sql.param([...sidoShapeCodes])}::text[]) as shape(code)
     where scheme.namespace = ${SIDO_SHAPE_SCHEME}
    on conflict (code_scheme_id, code) do nothing
  `);

  await db.execute(sql`
    insert into core.code_mapping
      (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
    select area.code_value_id, shape.code_value_id, declared.relation, ${validFrom}::timestamptz,
           evidence.observation_id, ${REVIEWED_STATUS}
      from unnest(
             ${sql.param(declaredMappings.map((row) => row.scheme))}::text[],
             ${sql.param(declaredMappings.map((row) => row.code))}::text[],
             ${sql.param(declaredMappings.map((row) => row.label))}::text[],
             ${sql.param(declaredMappings.map((row) => row.shapeCode))}::text[],
             ${sql.param(declaredMappings.map((row) => row.relation))}::text[]
           ) as declared(area_scheme, area_code, evidence_label, shape_code, relation)
      join core.code_scheme as area_scheme on area_scheme.namespace = declared.area_scheme
      join core.code_value as area
        on area.code_scheme_id = area_scheme.code_scheme_id and area.code = declared.area_code
      join core.code_scheme as shape_scheme on shape_scheme.namespace = ${SIDO_SHAPE_SCHEME}
      join core.code_value as shape
        on shape.code_scheme_id = shape_scheme.code_scheme_id and shape.code = declared.shape_code
      cross join lateral (
        select observed.observation_id
          from core.code_label_observation as observed
         where observed.code_value_id = area.code_value_id
           and regexp_replace(observed.label, '[[:space:]]', '', 'g') = declared.evidence_label
         order by observed.observed_at, observed.code_label_observation_id
         limit 1
      ) as evidence
     where not exists (
       select 1
         from core.code_mapping as present
        where present.from_code_value_id = area.code_value_id
          and present.to_code_value_id = shape.code_value_id
          and present.relation = declared.relation
     )
  `);
}
