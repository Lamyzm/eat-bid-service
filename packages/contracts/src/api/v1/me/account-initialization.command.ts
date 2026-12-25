/**
 * @module 책임: 계정을 만들 때 받는 네 가지(약관 시행일, 이름, 전화번호, 사업자등록번호)의 입력 꼴과 틀린 칸을 알려 주는 400 응답,
 * 지금 시행 중인 이용약관의 시행일을 소유한다(ADR 0144, #1090).
 */
import { z } from "zod";

import { businessNumberInputSchema } from "../../../atoms/business-number";
import { kstDateTextSchema } from "../../../atoms/calendar";
import { phoneNumberInputSchema } from "../../../atoms/phone-number";
import { problemDetailsSchema } from "../../../common/problem-details";

/**
 * 지금 시행 중인 이용약관의 시행일이다. 서버는 이 값과 다른 시행일의 동의를 받지 않는다. `/terms` 화면도 이 값을 읽는다 — 사용자가 읽은
 * 약관과 기록에 남는 약관이 같아야 한다. 약관을 바꿀 때는 이 값과 문안을 같은 변경에서 바꾼다.
 */
export const currentTermsEffectiveDate = "2026-12-10" as const;

/**
 * 이름은 사람이 읽고 부르는 글이라 글자가 하나 이상 있는지만 본다(보이지 않는 글자나 숫자뿐인 값은 이름이 아니다). 제어 문자와 줄 구분
 * 문자는 PostgreSQL text가 받지 못하거나 한 줄 표시를 깨뜨린다.
 */
const contactNameInputSchema = z.string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^(?=.*\p{L})[^\p{Cc}\p{Zl}\p{Zp}]+$/u);

/**
 * 계정 만들기 요청이다. 본문이 있으면 네 칸이 모두 필요하다. 꼴만 확인한다 — 전화번호가 본인 것인지는 운영자가 이용권을 열기 전에 전화로
 * 확인하고, eaT 기록에 없거나 다른 계정에 이미 있는 사업자등록번호도 받는다(ADR 0032 §7).
 */
export const accountInitializationCommandSchema = z.strictObject({
  termsEffectiveDate: kstDateTextSchema,
  contactName: contactNameInputSchema,
  phoneNumber: phoneNumberInputSchema,
  businessNumber: businessNumberInputSchema,
}).meta({ id: "AccountInitializationCommand" });

const accountInitializationFieldSchema = accountInitializationCommandSchema.keyof()
  .meta({ id: "AccountInitializationField" });

/** 요청 칸 이름이다. 400 응답이 틀린 칸을 이 순서로 알린다. */
export const accountInitializationFields = accountInitializationFieldSchema.options;

/**
 * 가입 요청의 400이다. 공통 Problem에 틀린 칸 이름만 더한다. 넣은 값과 이유는 싣지 않는다 — 값은 개인정보이고, 이유는 같은 schema로 먼저
 * 검사하는 화면이 안다. 깨진 JSON이나 모르는 칸처럼 칸으로 짚을 수 없는 오류에는 key가 없다.
 */
export const accountInitializationProblemSchema = problemDetailsSchema.safeExtend({
  invalidFields: z.array(accountInitializationFieldSchema).min(1).max(accountInitializationFields.length).optional(),
}).meta({ id: "AccountInitializationProblem" });

export type AccountInitializationField = z.infer<typeof accountInitializationFieldSchema>;
/** 화면이 보내는 표기와 서버가 검증 뒤 다루는 저장 꼴을 나눈다. 두 번호와 이름은 검증이 표기를 맞춘다. */
export type AccountInitializationCommand = z.input<typeof accountInitializationCommandSchema>;
export type AccountInitializationCommandInput = z.output<typeof accountInitializationCommandSchema>;
export type AccountInitializationProblem = z.infer<typeof accountInitializationProblemSchema>;
