/**
 * @module 책임: 운영자가 계정의 학습 업체를 정할 때 주고받는 명령과 결과의 공개 표현을 소유한다(ADR 0089 결정 4).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

export const designateLearnedFirmCommandSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  supplierPartyId: positiveBigintTextSchema,
}).meta({ id: "DesignateLearnedFirmCommand" });

export const learnedFirmDesignationSchema = z.strictObject({
  learnedPickDesignationId: positiveBigintTextSchema,
  workspaceId: positiveBigintTextSchema,
  supplierPartyId: positiveBigintTextSchema,
  designatedAt: instantTextSchema,
  designatedByPrincipalId: positiveBigintTextSchema,
  // 운영자 지정, 옛 학습 맞춤 스위치를 옮긴 줄, 지금은 없앤 번호 묶기를 무르며 되살린 옛 줄.
  cause: z.enum(["operator", "switch-migration", "link-cancelled"]),
}).meta({ id: "LearnedFirmDesignation" });

/**
 * 저장하지 못한 이유다. 409 대신 성공 응답 안의 결과로 돌려준다 — 공개 Problem code가 상태마다 하나라 이유를 가를 수 없다(스위치
 * 명령과 같은 이유).
 */
export const learnedFirmDesignationResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("designated"), designation: learnedFirmDesignationSchema }),
  z.strictObject({
    kind: z.literal("rejected"),
    rejection: z.discriminatedUnion("reason", [
      // 이 계정의 등록 사업자 가운데 이 업체로 이어지는 것이 없다.
      z.strictObject({ reason: z.literal("firm-not-registered") }),
      // 등록은 있지만 그 번호의 값은 다른 계정이 받는다.
      z.strictObject({ reason: z.literal("firm-held-elsewhere") }),
    ]),
  }),
]).meta({ id: "LearnedFirmDesignationResult" });

export type DesignateLearnedFirmCommand = z.infer<typeof designateLearnedFirmCommandSchema>;
export type LearnedFirmDesignation = z.infer<typeof learnedFirmDesignationSchema>;
export type LearnedFirmDesignationResult = z.infer<typeof learnedFirmDesignationResultSchema>;
