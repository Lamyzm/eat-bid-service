import { describe, expect, test } from "bun:test";

import { formatPhoneNumber, phoneNumberDialDigits, phoneNumberInputSchema, phoneNumberTextSchema } from "./phone-number";

describe("전화번호 wire 형태", () => {
  test("휴대폰·서울·지역·대표번호를 하이픈 넣은 꼴로 받는다", () => {
    for (const value of ["010-1234-5678", "011-123-4567", "02-123-4567", "02-1234-5678", "055-123-4567", "070-1234-5678", "1588-1234"]) {
      expect(phoneNumberTextSchema.safeParse(value).success).toBe(true);
    }
  });

  test("앞번호가 네 자리인 안심번호와 평생번호를 받는다", () => {
    for (const value of ["0507-1234-5678", "0502-123-4567", "0505-123-4567"]) {
      expect(phoneNumberTextSchema.safeParse(value).success).toBe(true);
    }
  });

  test("안심번호는 어떻게 적어도 앞 네 자리를 한 덩이로 맞춘다", () => {
    for (const value of ["050712345678", "0507-1234-5678", "0507 1234 5678", "0507.1234.5678"]) {
      expect(phoneNumberInputSchema.parse(value)).toBe("0507-1234-5678");
    }
    for (const value of ["05021234567", "0502-123-4567", "050-2123-4567"]) {
      expect(phoneNumberInputSchema.parse(value)).toBe("0502-123-4567");
    }
  });

  test("예전에 세 자리 앞번호로 나눠 저장한 050 번호도 읽는다", () => {
    expect(phoneNumberTextSchema.safeParse("050-2123-4567").success).toBe(true);
  });

  test("자릿수가 모자라거나 넘치는 안심번호는 받지 않는다", () => {
    for (const value of ["0507-12345-5678", "0507123456789", "0507-12-5678", "0507125678", "050-712-5678"]) {
      expect(phoneNumberInputSchema.safeParse(value).success).toBe(false);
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
    expect(phoneNumberDialDigits("0507-1234-5678")).toBe("050712345678");
  });
});
