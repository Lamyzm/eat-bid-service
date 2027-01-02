/** @module 책임: 운영자가 업체마다 만들고 끄는 투찰 기록 링크의 표현을 소유한다(ADR 0163). */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { firmRecordTokenTextSchema } from "../../../atoms/firm-record-token";
import { positiveBigintTextSchema } from "../../../atoms/identifier";

/**
 * 지금 열 수 있는 링크다. 끈 링크와 기한이 지난 링크는 싣지 않는다. 주소는 화면이 자기 origin과 기록 화면의 경로로 만든다. `opensThroughKst`는 기록이
 * 열리는 마지막 날이고 그날을 포함한다.
 */
export const operatorFirmRecordLinkSchema = z.strictObject({
  token: firmRecordTokenTextSchema,
  opensThroughKst: kstDateTextSchema,
}).meta({ id: "OperatorFirmRecordLink" });

/** `hasRecord`가 false면 지난달까지 12달에 결과가 정해진 공고가 없어 보낼 기록이 없다. */
export const operatorFirmRecordLinkStateSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  hasRecord: z.boolean(),
  link: operatorFirmRecordLinkSchema.nullable(),
}).meta({ id: "OperatorFirmRecordLinkV1Response" });

/** `no-record`는 보낼 기록이 없어 링크를 만들지 않은 것이다. */
export const issueOperatorFirmRecordLinkOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("issued"), link: operatorFirmRecordLinkSchema }),
  z.strictObject({ kind: z.literal("no-record") }),
]).meta({ id: "IssueOperatorFirmRecordLinkOutcome" });

export type OperatorFirmRecordLink = z.infer<typeof operatorFirmRecordLinkSchema>;
export type OperatorFirmRecordLinkV1Response = z.infer<typeof operatorFirmRecordLinkStateSchema>;
export type IssueOperatorFirmRecordLinkOutcome = z.infer<typeof issueOperatorFirmRecordLinkOutcomeSchema>;
