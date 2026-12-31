/**
 * @module 책임: 운영자가 계정의 학습 업체와 같은 사업자번호의 연결 계정을 정·바꾸·무를 때 주고받는 결정·결과·다른 계정에 생길 일의 공개 표현을 소유한다(ADR 0089 결정 3·4).
 *
 * 학습 지정과 연결 계정을 한 파일에 두는 이유: 둘 다 운영자가 고객 계정의 등록 사업장을 두고 내리는 결정이고, 이력 줄의 모양과 업체 표현이 같다.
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

/**
 * 번호를 어느 계정의 묶음으로 정할지다. 묶음은 한 공고에서 서로 다른 값을 받아야 하는 사업자번호들이고, 번호 하나는 한 묶음에만 든다(ADR 0148 결정 4).
 * 그 번호를 등록하지 않은 계정도 고를 수 있다.
 */
export const linkBusinessNumberCommandSchema = z.strictObject({ workspaceId: positiveBigintTextSchema }).meta({ id: "LinkBusinessNumberCommand" });

/** 미리 보기도 정하기와 같은 계정을 받는다. 두 입력이 갈리면 미리 본 일과 실제로 생기는 일이 다른 계정의 것이 된다. */
export const numberLinkPreviewQuerySchema = z.strictObject({ workspaceId: positiveBigintTextSchema }).meta({ id: "NumberLinkPreviewQuery" });

/** 계정 하나에 생기는 일이다. 단추 위에 굵게 적을 사실(번호가 어느 묶음에서 어느 묶음으로 옮겨 가는가)을 화면이 여기서 만든다. */
export const numberLinkEffectSchema = z.strictObject({
  workspace: z.strictObject({ workspaceId: positiveBigintTextSchema, name: z.string().min(1).max(200) }),
  // 이 계정이 이 번호를 지금 등록해 둔 등록이다. 등록하지 않은 계정의 묶음으로 옮겼으면 null이다.
  registeredBusinessId: positiveBigintTextSchema.nullable(),
  // 이 번호의 업체다. 서버 대조로 아직 이어지지 않았으면 null이다.
  firm: supplierFirmSchema.nullable(),
  // 이 번호가 이 계정의 묶음에 드는가다. 값을 받는지와는 다르다. 이용권이 있으면 묶음이 다른 계정이어도 등록한 번호의 값을 본다.
  holdsBefore: z.boolean(),
  holdsAfter: z.boolean(),
  // 연결이 학습 업체를 바꾸던 때의 key다. 이제 보내지 않는다. 필수 key를 한 번에 지우면 배포 중 옛 server의 응답을 strict schema가 거부하므로
  // 선택으로만 바꾸고, 지우는 일은 이 버전이 배포된 뒤의 변경이 한다(time-and-value-contracts §7).
  learnedFirmBefore: supplierFirmSchema.nullable().optional(),
  learnedFirmAfter: supplierFirmSchema.nullable().optional(),
}).meta({ id: "NumberLinkEffect" });

export const numberLinkSituationSchema = z.strictObject({
  businessNumber: businessNumberTextSchema,
  // 지금(결과 응답이면 쓰기 뒤) 연결 계정 결정이다. 없으면 이용권이 있는 계정 가운데 먼저 등록한 계정의 묶음이다.
  currentDecision: numberLinkDecisionSchema.nullable(),
  // 이 번호를 등록한 계정이 등록 순서대로 오고, 등록하지 않았지만 앞이나 뒤의 묶음인 계정이 그다음이다.
  effects: z.array(numberLinkEffectSchema).max(50),
}).meta({ id: "NumberLinkSituation" });

export const numberLinkCommandResultSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("linked"), decision: numberLinkDecisionSchema, situation: numberLinkSituationSchema }),
  z.strictObject({ kind: z.literal("cancelled"), decision: numberLinkDecisionSchema, situation: numberLinkSituationSchema }),
  z.strictObject({
    kind: z.literal("rejected"),
    rejection: z.discriminatedUnion("reason", [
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
export type LinkBusinessNumberCommand = z.infer<typeof linkBusinessNumberCommandSchema>;
export type NumberLinkPreviewQuery = z.infer<typeof numberLinkPreviewQuerySchema>;
export type NumberLinkDecision = z.infer<typeof numberLinkDecisionSchema>;
export type NumberLinkEffect = z.infer<typeof numberLinkEffectSchema>;
export type NumberLinkSituation = z.infer<typeof numberLinkSituationSchema>;
export type NumberLinkCommandResult = z.infer<typeof numberLinkCommandResultSchema>;
