/**
 * @module 책임: 업체 전화번호 칸 하나의 판정 — 적은 글이 계약 `phoneNumberInputSchema`로 정본 꼴 번호가 되는가와 그 칸의 오류 글 — 을
 * 소유한다(#868). 칸 검증과 저장이 같은 판정을 한 곳에서 쓴다.
 */
import { phoneNumberInputSchema } from '@/api/operator';

const CHECK_NUMBER = '전화번호를 다시 확인해 주세요';

/** 적은 글을 정본 꼴 번호로 바꾼다. 꼴이 틀리면 null이다. */
export function firmPhoneNumber(text: string) {
  const parsed = phoneNumberInputSchema.safeParse(text.trim());
  return parsed.success ? parsed.data : null;
}

/** 칸의 오류 글이다. 맞으면 없다. */
export function firmPhoneError(text: string): string | undefined {
  return firmPhoneNumber(text) === null ? CHECK_NUMBER : undefined;
}
