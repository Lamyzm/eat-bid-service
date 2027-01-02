/**
 * @module 책임: 오늘 전국 소식의 공고지역별 건수(`getIntakeRegionCounts`) 공개 V1 응답 — 시도·시군구마다 새 공고·결과·오늘 개찰 수와 계보 —
 * schema를 소유한다(#1182). 홈 `전국 현황판`의 지도·시군구 타일·볼 소식 단추가 이 수 하나로 그려진다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { collectedResultsSchema, martBuildLineageSchema } from "../../../values/mart-lineage";
import { sidoShapeKeySchema } from "../analysis/areas/area-national.response";

/**
 * 한 지역의 오늘(KST) 건수 넷이다. 갈래마다 세는 대상이 다르다.
 *
 * - `notices`: 오늘 처음 보인 공고다. 오늘 수집의 새 공고 갈래(`listTodayIntake kind=notices`)와 같은 줄이라, 그 뒤 취소된 공고도 센다.
 * - `results`: 명단이 오늘 처음 보인 결과다(`listTodayIntake kind=results`와 같은 줄). 어제 개찰했어도 오늘 나왔으면 센다.
 * - `openings`: 오늘 개찰하는 공고다(`getIntakeOpenings`와 같은 줄, 취소 공고 제외).
 * - `opened`: `openings` 가운데 결과가 나온 공고다. 명단이 있거나, 명단 없이 eaT가 유찰이라고 한 공고다. `results`와 다른 수다 — 화면의
 *   남은 개찰 수는 `openings - opened`, 진행 막대는 `opened / openings`다.
 */
export const intakeRegionCountsSchema = z.strictObject({
  notices: nonNegativeCountSchema,
  results: nonNegativeCountSchema,
  openings: nonNegativeCountSchema,
  opened: nonNegativeCountSchema,
}).meta({ id: "IntakeRegionCounts" });
export type IntakeRegionCounts = z.infer<typeof intakeRegionCountsSchema>;

/** 시도 하나에 싣는 시군구 수의 상한이다. 목록에서 고를 수 있는 시군구 수도 같다. */
export const intakeRegionMaxSigungus = 64;

/** 시군구 하나다. 오늘 소식이 0건인 시군구도 싣는다 — 타일은 자리를 비우지 않고 0건으로 그린다. */
export const intakeRegionSigunguSchema = z.strictObject({
  sigungu: codeReferenceSchema,
  counts: intakeRegionCountsSchema,
}).meta({ id: "IntakeRegionSigungu" });
export type IntakeRegionSigungu = z.infer<typeof intakeRegionSigunguSchema>;

/**
 * 시도 하나다. 시도·시군구는 eaT **공고지역**(학교 소재지) 체계이고 참가제한지역과 섞지 않는다(AGENTS 6). 시군구 목록은
 * `core.code_mapping`의 부모 관계에서 읽는다. `counts`는 `sigungus`의 합에 시군구를 번역하지 못한 `unknownSigungu`를 더한 수다.
 */
export const intakeRegionSidoSchema = z.strictObject({
  sido: codeReferenceSchema,
  shapeKeys: z.array(sidoShapeKeySchema).max(4),
  counts: intakeRegionCountsSchema,
  sigungus: z.array(intakeRegionSigunguSchema).max(intakeRegionMaxSigungus),
  unknownSigungu: intakeRegionCountsSchema,
  /**
   * `counts`에 이미 더해 따로 싣지 않은 통합 전 시도다(`include=folded-sidos`를 보낸 요청에만). 사업장 지역이 이 코드일 때 받는 시도를 찾고,
   * 코드값 하나로 거르는 화면(`하루 그림`)이 빠뜨리는 개찰이 있는지 본다.
   */
  foldedSidos: z.array(z.strictObject({ sido: codeReferenceSchema, openings: nonNegativeCountSchema })).max(4).optional(),
}).meta({ id: "IntakeRegionSido" });
export type IntakeRegionSido = z.infer<typeof intakeRegionSidoSchema>;

/**
 * 전국 소식 두 갈래의 계보다. 새 공고는 열린 공고 snapshot의 활성 build에서 읽는다. 결과와 개찰 수는 회차 요약의 활성 build와 그 뒤에 들어온 수집을
 * 합쳐 읽고, 담은 범위를 `collected`에 싣는다(`include=collected`를 보낸 요청에만, 활성 build가 없으면 null, ADR 0140). 갈래의 활성 build가 없으면 그
 * 계보 전체가 null이고 그 갈래의 수는 0이다. `calculationVersion`은 갈래마다 오늘 줄을 고르고 섞는 규칙의 버전이다(AGENTS 7).
 */
export const intakeNationalMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  day: kstDateTextSchema,
  lineage: z.strictObject({ notices: martBuildLineageSchema, results: martBuildLineageSchema }),
  collected: collectedResultsSchema.nullable().optional(),
  calculationVersion: z.string().min(1).max(32),
}).meta({ id: "IntakeNationalMeta" });

/**
 * - `totals`는 전국 건수이며 `sidos` 합에 `unknownRegion`을 더한 수다. 공고지역 시도를 번역하지 못한 줄은 지도에서 사라지게 두지 않고
 *   `unknownRegion`으로 남긴다(화면 `지역 미표시`, AGENTS 3).
 * - `sidos`는 활성 시도 전부다(0건 포함). eaT가 그만 쓴다고 말한 시도·시군구 코드는 오늘 소식이 있을 때만 싣는다. 순서는 시도 코드값
 *   id다 — 화면이 건수로 차례를 다시 정한다.
 * - `nextOpening`은 오늘 개찰이 없을 때만 있는 다음 개찰일과 그날 공고 수다(14일 안, `getIntakeOpenings`와 같은 창). 취소 공고만 있는 날은
 *   건너뛴다. 없으면 null이다.
 */
export const intakeRegionsV1ResponseSchema = z.strictObject({
  totals: intakeRegionCountsSchema,
  sidos: z.array(intakeRegionSidoSchema).max(64),
  unknownRegion: intakeRegionCountsSchema,
  nextOpening: z.strictObject({ day: kstDateTextSchema, openings: nonNegativeCountSchema }).nullable(),
  meta: intakeNationalMetaSchema,
}).meta({ id: "IntakeRegionsV1Response" });
export type IntakeRegionsV1Response = z.infer<typeof intakeRegionsV1ResponseSchema>;
