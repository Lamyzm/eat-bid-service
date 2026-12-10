/**
 * @module 책임: 운영자가 사업장의 넣을 공고 지역(eaT 참가제한지역)을 보고 정할 때 주고받는 사업장 지역 줄·지역 바꾸기 명령·지역 모르는
 * 사업장 줄의 공개 표현을 소유한다(#482, ADR 0089 기록 #419).
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { bidBoardBusinessAreaSourceSchema } from "../me/bid-board.response";

/**
 * 사업장 한 곳의 넣을 공고 지역이다. 출처는 넣을 공고 목록과 같은 규칙에서 온다 — 지난 12달 투찰의 참가제한지역이 먼저이고, 없으면
 * 운영자가 정한 지역, 둘 다 없으면 `unset`이다. 지난 투찰이 있는 사업장에 운영자가 지역을 적어도 목록은 투찰 기록을 따른다(AGENTS 3).
 */
export const operatorBusinessAreaSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  source: bidBoardBusinessAreaSourceSchema,
  // `unset`이면 비어 있다. 코드 순이다.
  eligibilityAreas: z.array(eligibilityAreaSchema).max(maxEligibilityAreaSelection),
}).meta({ id: "OperatorBusinessArea" });

/**
 * 사업장 하나의 운영자 지역을 통째로 바꾼다. 빈 배열은 운영자 지역을 지운다(그 사업장은 지난 투찰이 없으면 `unset`으로 돌아간다).
 * 코드는 eaT 참가제한지역 체계의 code value id만 받는다 — 다른 체계 id가 오면 서버가 400으로 거절한다(AGENTS 6). 같은 id가 두 번
 * 오면 하나로 접는다. 행위자는 세션에서 온다.
 */
export const setOperatorBusinessAreasCommandSchema = z.strictObject({
  codeValueIds: z.array(positiveBigintTextSchema).max(maxEligibilityAreaSelection),
}).meta({ id: "SetOperatorBusinessAreasCommand" });

/**
 * 지역을 모르는 사업장이 eaT 업체와 이어진 모양이다. `unobserved`는 번호가 개찰 명단에 한 번도 없는 처음 들어오는 업체(또는 번호
 * 오타), `linked`는 업체는 있는데 지난 12달 투찰이 없는 업체, `conflict`는 번호가 업체 둘을 가리킨다.
 */
export const operatorUnsetBusinessSupplierSchema = z.enum(["linked", "unobserved", "conflict"])
  .meta({ id: "OperatorUnsetBusinessSupplier" });

/** 운영자 할 일 한 줄이다. 이름은 eaT 명단에 가장 최근 오른 상호이고 없으면 null이다(번호로 부른다). */
export const operatorUnsetBusinessSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  registeredAt: instantTextSchema,
  label: z.string().min(1).nullable(),
  supplier: operatorUnsetBusinessSupplierSchema,
}).meta({ id: "OperatorUnsetBusiness" });

/** 한 응답이 싣는 지역 모르는 사업장 수의 상한이다. 넘으면 `truncated`가 참이다 — 빠졌다는 사실을 화면이 말한다. */
export const maxOperatorUnsetBusinesses = 200;

export type OperatorBusinessArea = z.infer<typeof operatorBusinessAreaSchema>;
export type SetOperatorBusinessAreasCommand = z.infer<typeof setOperatorBusinessAreasCommandSchema>;
export type OperatorUnsetBusinessSupplier = z.infer<typeof operatorUnsetBusinessSupplierSchema>;
export type OperatorUnsetBusiness = z.infer<typeof operatorUnsetBusinessSchema>;
