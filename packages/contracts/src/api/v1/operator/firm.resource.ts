/** @module 책임: 운영자가 업체를 찾고 다시 고를 때 주고받는 검색어·후보·최근 본 업체 한 줄의 공개 표현을 소유한다(#251). */
import { z } from "zod";

import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { supplierFirmSchema } from "../../../values/supplier-firm";

/** 후보 상한이다. 이름 일부가 흔하면 후보가 수백이라, 더 좁혀 쓰게 하고 응답을 키우지 않는다. */
export const maxOperatorFirmCandidates = 20;
/** 업체 막대에 보이는 최근 칩 수다(#251). */
export const maxOperatorRecentFirms = 10;

/**
 * 검색어는 사업자번호(열 자리 전부나 앞부분, 하이픈 허용) 또는 eaT 업체명 일부다. 어느 쪽인지는 서버가 숫자만 남겨 가린다.
 * 한 글자는 후보가 수천이라 받지 않는다. 앞뒤 공백은 서버가 걷는다 — 계약에 trim을 두면 portable graph에 transform이 들어간다.
 */
export const operatorFirmSearchQuerySchema = z.strictObject({
  q: z.string().min(2).max(40),
}).meta({ id: "OperatorFirmSearchQuery" });

/**
 * 검색 후보 한 줄이다. 같은 이름의 업체를 가르는 재료는 그 업체가 가장 최근에 오른 명단 한 줄에서만 읽는다 — 그 공고의 개찰 시각과
 * 그 공고의 eaT 참가제한지역이다.
 *
 * 후보마다 석 달 넣은 수를 세지 않는 이유는 비용이다(2026-12-05 운영 측정): 업체 명단 줄이 공고 순서로 흩어져 있어 큰 업체 스무 곳의
 * 석 달을 세면 캐시가 빈 첫 조회가 17초다. 넣은 수와 지역은 업체를 고른 뒤 둘러보기 응답이 맞춤 창 기준으로 싣는다.
 */
export const operatorFirmCandidateSchema = supplierFirmSchema.safeExtend({
  // 가장 최근에 오른 명단의 개찰 시각이다. 이름이 관측된 명단이 없으면 null이다.
  lastOpenedAt: instantTextSchema.nullable(),
  // 그 공고의 eaT 참가제한지역 코드다. 명단이 없거나 그 공고의 제한지역이 관측되지 않았으면 null이다(빈 배열과 다르다).
  latestEligibilityAreas: z.array(eligibilityAreaSchema).max(maxEligibilityAreaSelection).nullable(),
}).meta({ id: "OperatorFirmCandidate" });

export const operatorRecentFirmSchema = supplierFirmSchema.safeExtend({
  viewedAt: instantTextSchema,
}).meta({ id: "OperatorRecentFirm" });

export type OperatorFirmSearchQuery = z.output<typeof operatorFirmSearchQuerySchema>;
export type OperatorFirmCandidate = z.infer<typeof operatorFirmCandidateSchema>;
export type OperatorRecentFirm = z.infer<typeof operatorRecentFirmSchema>;
