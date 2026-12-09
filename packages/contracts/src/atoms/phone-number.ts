/**
 * @module 책임: 한국 전화번호의 canonical wire 형태(하이픈 포함)와 사람이 적은 표기를 그 형태로 맞추는 입력 경계를 소유한다.
 *
 * 형식 검증일 뿐 실재·소유 증명이 아니다. 하이픈 있는 형태를 canonical로 두는 이유는 고객 화면이 이 글을 그대로 보이기 때문이다 —
 * 숫자만 저장하면 화면마다 하이픈을 다시 넣는 규칙을 따로 갖게 된다. `tel:` 링크는 하이픈을 걷어 쓴다.
 */
import { z } from "zod";

const canonicalPhoneNumberPattern = /^(?:02-[0-9]{3,4}-[0-9]{4}|0[1-9][0-9]-[0-9]{3,4}-[0-9]{4}|1[5-9][0-9]{2}-[0-9]{4})$/;

/** 숫자만 남긴 번호를 지역번호·국번·번호로 나눠 하이픈을 넣는다. 나눌 수 없으면 입력을 그대로 돌려 canonical 검증이 거절하게 한다. */
export function formatPhoneNumber(value: string): string {
  const digits = value.replace(/[\s‐-―\-().]/g, "");
  if (!/^[0-9]+$/.test(digits)) return value;
  if (digits.startsWith("02") && (digits.length === 9 || digits.length === 10)) {
    return `02-${digits.slice(2, -4)}-${digits.slice(-4)}`;
  }
  if (digits.startsWith("0") && (digits.length === 10 || digits.length === 11)) {
    return `${digits.slice(0, 3)}-${digits.slice(3, -4)}-${digits.slice(-4)}`;
  }
  if (/^1[5-9]/.test(digits) && digits.length === 8) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return value;
}

/** `tel:` 링크에 넣는 숫자만의 형태다. */
export function phoneNumberDialDigits(phoneNumber: string): string {
  return phoneNumber.replace(/[^0-9]/g, "");
}

export const phoneNumberTextSchema = z.string()
  .max(13)
  .regex(canonicalPhoneNumberPattern)
  .meta({
    id: "PhoneNumberText",
    description: "Canonical hyphenated Korean phone number text, e.g. 010-1234-5678, 02-123-4567 or 1588-1234.",
    example: "010-1234-5678",
  });

/** 사람이 화면에 적은 표기(`01012345678`, `010 1234 5678`)를 canonical 형태로 맞춘다. 입력 경계에서만 쓴다. */
export const phoneNumberInputSchema = z.string()
  .max(24)
  .transform(formatPhoneNumber)
  .pipe(phoneNumberTextSchema);
