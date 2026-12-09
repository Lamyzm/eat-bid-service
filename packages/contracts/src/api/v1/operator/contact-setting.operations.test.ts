import { describe, expect, test } from "bun:test";

import { myContactV1Operations } from "../me/contact.operations";
import { operatorContactSettingV1Operations } from "./contact-setting.operations";

const put = operatorContactSettingV1Operations.putOperatorContactSetting;
const bankAccount = { bankName: "농협", accountNumber: "301-0000-0000-00", accountHolder: "eatbid" };

describe("운영자 연락처 설정 계약", () => {
  test("운영자 경로와 고객 경로가 따로 있다", () => {
    expect(operatorContactSettingV1Operations.getOperatorContactSetting.path).toBe("/api/v1/operator/contact-setting");
    expect(put.path).toBe("/api/v1/operator/contact-setting");
    expect(myContactV1Operations.getMyOperatorContact.path).toBe("/api/v1/me/operator-contact");
    expect(myContactV1Operations.putMyContactPhone.path).toBe("/api/v1/me/contact-phone");
  });

  test("전화번호와 계좌를 함께 넣거나 비운다", () => {
    expect(put.bodySchema.safeParse({ phoneNumber: "010-1234-5678", bankAccount }).success).toBe(true);
    expect(put.bodySchema.safeParse({ phoneNumber: null, bankAccount: null }).success).toBe(true);
  });

  test("계좌 칸 일부만 있으면 받지 않는다", () => {
    expect(put.bodySchema.safeParse({ phoneNumber: null, bankAccount: { bankName: "농협" } }).success).toBe(false);
    expect(put.bodySchema.safeParse({ phoneNumber: null, bankAccount: { ...bankAccount, accountHolder: " " } }).success)
      .toBe(false);
  });

  test("계좌번호는 숫자와 하이픈만 받는다", () => {
    expect(put.bodySchema.safeParse({ phoneNumber: null, bankAccount: { ...bankAccount, accountNumber: "301 0000" } }).success)
      .toBe(false);
  });

  test("금액 칸은 받지 않는다", () => {
    expect(put.bodySchema.safeParse({ phoneNumber: null, bankAccount: null, amount: "100000" }).success).toBe(false);
  });

  test("고객 전화번호는 넣지 않아도 된다", () => {
    expect(myContactV1Operations.putMyContactPhone.bodySchema.safeParse({ phoneNumber: null }).success).toBe(true);
    expect(myContactV1Operations.putMyContactPhone.bodySchema.safeParse({ phoneNumber: "01012345678" }).success).toBe(false);
  });
});
