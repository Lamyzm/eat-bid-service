/**
 * @module 책임: 운영자가 계정의 학습 업체와 같은 사업자번호의 연결 계정을 정·바꾸·무를 때 주고받는 결정·결과·다른 계정에 생길 일의 공개 표현을 소유한다(ADR 0089 결정 3·4).
 *
 * 학습 지정과 연결 계정을 한 파일에 두는 이유: 연결 계정 결정의 결과 상자가 "학습 업체가 바뀌어요"를 같은 업체 표현으로 말해야 하고,
 * 둘의 거절 이유가 같은 규칙(그 번호의 값을 어느 계정이 받는가)에서 나온다.
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { supplierFirmSchema } from "../../../values/supplier-firm";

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
  // 운영자 지정, 옛 학습 맞춤 스위치를 옮긴 줄, 연결 계정 결정을 무르며 되살린 줄.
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

export const numberLinkDecisionSchema = z.strictObject({
  businessNumberLinkId: positiveBigintTextSchema,
  // 운영자 화면은 사업자번호를 전체로 본다. 응답 본문의 값일 뿐 URL·조인 키가 아니다(AGENTS 2).
  businessNumber: businessNumberTextSchema,
  workspaceId: positiveBigintTextSchema,
  decidedAt: instantTextSchema,
  decidedByPrincipalId: positiveBigintTextSchema,
  cause: z.enum(["link", "relink"]),
  cancelledAt: instantTextSchema.nullable(),
}).meta({ id: "NumberLinkDecision" });

/** 이 번호를 등록한 계정 하나에 생기는 일이다. 단추 위에 굵게 적을 사실(값이 멈춤·학습 업체가 바뀜)을 화면이 여기서 만든다. */
export const numberLinkEffectSchema = z.strictObject({
  workspace: z.strictObject({ workspaceId: positiveBigintTextSchema, name: z.string().min(1).max(200) }),
  registeredBusinessId: positiveBigintTextSchema,
  // 이 번호의 업체다. 서버 대조로 아직 이어지지 않았으면 null이다.
  firm: supplierFirmSchema.nullable(),
  holdsBefore: z.boolean(),
  holdsAfter: z.boolean(),
  learnedFirmBefore: supplierFirmSchema.nullable(),
  learnedFirmAfter: supplierFirmSchema.nullable(),
}).meta({ id: "NumberLinkEffect" });

export const numberLinkSituationSchema = z.strictObject({
  businessNumber: businessNumberTextSchema,
  // 지금(결과 응답이면 쓰기 뒤) 연결 계정 결정이다. 없으면 먼저 등록한 계정이 받는다.
  currentDecision: numberLinkDecisionSchema.nullable(),
  // 이 번호를 등록한 계정마다 한 줄이다. 등록 순서대로다.
  effects: z.array(numberLinkEffectSchema).max(50),
}).meta({ id: "NumberLinkSituation" });

export const numberLinkCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("linked"), decision: numberLinkDecisionSchema, situation: numberLinkSituationSchema }),
  z.strictObject({ kind: z.literal("cancelled"), decision: numberLinkDecisionSchema, situation: numberLinkSituationSchema }),
  z.strictObject({
    kind: z.literal("rejected"),
    rejection: z.discriminatedUnion("reason", [
      // 이 번호를 등록한 계정이 하나뿐이다.
      z.strictObject({ reason: z.literal("number-not-shared") }),
      // 이미 연결 계정이 있다. 옮기려면 연결 바꾸기다.
      z.strictObject({ reason: z.literal("already-decided"), decidedWorkspaceId: positiveBigintTextSchema }),
      // 아직 연결 계정이 없다. 바꾸기 전에 정하기다.
      z.strictObject({ reason: z.literal("not-decided") }),
      z.strictObject({ reason: z.literal("already-linked-here") }),
      // 취소는 그 번호의 가장 나중 결정만이다.
      z.strictObject({ reason: z.literal("not-latest") }),
      z.strictObject({ reason: z.literal("already-cancelled") }),
      // 오늘 정한 결정만 오늘(KST) 안에 무른다.
      z.strictObject({ reason: z.literal("past-deadline"), deadline: instantTextSchema }),
    ]),
  }),
]).meta({ id: "NumberLinkCommandResult" });

export type DesignateLearnedFirmCommand = z.infer<typeof designateLearnedFirmCommandSchema>;
export type LearnedFirmDesignation = z.infer<typeof learnedFirmDesignationSchema>;
export type LearnedFirmDesignationResult = z.infer<typeof learnedFirmDesignationResultSchema>;
export type NumberLinkDecision = z.infer<typeof numberLinkDecisionSchema>;
export type NumberLinkEffect = z.infer<typeof numberLinkEffectSchema>;
export type NumberLinkSituation = z.infer<typeof numberLinkSituationSchema>;
export type NumberLinkCommandResult = z.infer<typeof numberLinkCommandResultSchema>;
