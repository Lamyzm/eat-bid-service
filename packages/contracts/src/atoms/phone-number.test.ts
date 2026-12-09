import { describe, expect, test } from "bun:test";

import { formatPhoneNumber, phoneNumberDialDigits, phoneNumberInputSchema, phoneNumberTextSchema } from "./phone-number";

describe("전화번호 wire 형태", () => {
  test("휴대폰·서울·지역·대표번호를 하이픈 넣은 꼴로 받는다", () => {
    for (const value of ["010-1234-5678", "011-123-4567", "02-123-4567", "02-1234-5678", "055-123-4567", "070-1234-5678", "1588-1234"]) {
      expect(phoneNumberTextSchema.safeParse(value).success).toBe(true);
    }
  });

  test("하이픈 없는 숫자·글자·국가번호는 canonical로 받지 않는다", () => {
    for (const value of ["01012345678", "010-1234-567", "+82-10-1234-5678", "전화 010-1234-5678", "", "0000-0000"]) {
      expect(phoneNumberTextSchema.safeParse(value).success).toBe(false);
    }
  });

  test("사람이 적은 표기를 canonical로 맞춘다", () => {
    expect(phoneNumberInputSchema.parse("01012345678")).toBe("010-1234-5678");
    expect(phoneNumberInputSchema.parse("010 1234 5678")).toBe("010-1234-5678");
    expect(phoneNumberInputSchema.parse("021234567")).toBe("02-123-4567");
    expect(phoneNumberInputSchema.parse("0551234567")).toBe("055-123-4567");
    expect(phoneNumberInputSchema.parse("15881234")).toBe("1588-1234");
    expect(phoneNumberInputSchema.safeParse("12345").success).toBe(false);
  });

  test("나눌 수 없는 표기는 그대로 돌려 검증이 거절하게 한다", () => {
    expect(formatPhoneNumber("abc")).toBe("abc");
  });

  test("전화 걸기 링크에는 숫자만 쓴다", () => {
    expect(phoneNumberDialDigits("010-1234-5678")).toBe("01012345678");
  });
});
