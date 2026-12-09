/**
 * @module 책임: 고객 화면의 연락처 줄·입금 계좌 줄에 싣는 운영자 연락 수단(전화번호·입금 계좌)의 공개 표현을 소유한다(ADR 0089 결정 7).
 *
 * 운영자가 넣는 조회·명령과 고객이 읽는 조회가 같은 꼴을 쓴다. 꼴이 둘이면 운영자가 넣은 값과 고객이 본 값이 어긋날 수 있다.
 */
import { z } from "zod";

import { phoneNumberTextSchema } from "../atoms/phone-number";

/**
 * 계좌는 세 칸이 함께 있거나 통째로 null이다. 은행만 있는 계좌는 입금할 수 없는 반쪽 안내라 받지 않는다. 계좌번호는 은행마다
 * 자리 나눔이 달라 숫자와 하이픈만 확인하고 운영자가 적은 그대로 보인다. 정체성이 아니라 안내 글이다.
 */
export const bankAccountSchema = z.strictObject({
  bankName: z.string().min(1).max(20).regex(/^\S(?:.*\S)?$/),
  accountNumber: z.string().min(6).max(30).regex(/^[0-9]+(?:-[0-9]+)*$/),
  accountHolder: z.string().min(1).max(30).regex(/^\S(?:.*\S)?$/),
}).meta({
  id: "BankAccount",
  description: "Deposit bank account shown to customers: bank name, account number as written by the operator, and holder name.",
});

/** 비어 있는 칸은 null이다. 고객 쪽은 null인 줄을 그리지 않는다(ADR 0089 결정 7). 금액은 요금이 정해질 때까지 싣지 않는다. */
export const operatorContactSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema.nullable(),
  bankAccount: bankAccountSchema.nullable(),
}).meta({
  id: "OperatorContact",
  description: "Operator phone number and deposit account shown to customers; null fields are not rendered.",
});

export type BankAccount = z.infer<typeof bankAccountSchema>;
export type OperatorContact = z.infer<typeof operatorContactSchema>;
