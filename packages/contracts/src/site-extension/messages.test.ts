import { describe, expect, test } from "bun:test";

import { extensionPresenceReplySchema, openNoticeReplySchema, siteExtensionRequestSchema } from "./messages";

const accepts = (value: unknown) => siteExtensionRequestSchema.safeParse(value).success;

describe("사이트와 확장의 통로", () => {
  test("확장이 있는지와 공고 열기 둘만 받는다", () => {
    expect(accepts({ type: "eatbid:presence" })).toBe(true);
    expect(accepts({ type: "eatbid:open-notice", externalBidId: "900000000001" })).toBe(true);
    for (const type of ["eatbid:fill-eat-amount", "eatbid:bid-value", "eatbid:update", ""]) expect(accepts({ type }), type).toBe(false);
  });

  test("숫자로만 된 공고 id를 받고 다른 글자나 덧붙인 칸은 받지 않는다", () => {
    for (const externalBidId of ["", "0", "057", "57 ", "57;1", "E261204-702470-0", "1234567890123", 900000000001, null]) {
      expect(accepts({ type: "eatbid:open-notice", externalBidId }), String(externalBidId)).toBe(false);
    }
    expect(accepts({ type: "eatbid:open-notice", externalBidId: "900000000001", amount: "3503135" })).toBe(false);
  });

  test("새 확장이 답에 칸이나 까닭을 더해도 옛 사이트가 읽는다", () => {
    expect(extensionPresenceReplySchema.parse({ version: "0.2.0", can: ["open-notice", "later"], more: 1 })).toEqual({ version: "0.2.0", can: ["open-notice", "later"] });
    expect(openNoticeReplySchema.parse({ ok: false, reason: "later" })).toEqual({ ok: false, reason: "not-shown" });
    expect(openNoticeReplySchema.parse({ ok: true, more: 1 })).toEqual({ ok: true });
    expect(openNoticeReplySchema.safeParse(undefined).success).toBe(false);
  });
});
