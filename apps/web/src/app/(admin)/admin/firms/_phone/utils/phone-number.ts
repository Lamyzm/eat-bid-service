/**
 * @module 책임: 번호 칸에 적거나 붙여넣은 글이 계약 `phoneNumberInputSchema`로 정본 꼴 번호가 되는가와, 아닐 때 그 칸에 적을 글을 정한다(#868·#1685). 칸 검증과
 * 저장이 같은 판정을 쓴다.
 */
import { phoneNumberInputSchema } from '@/api/operator';

const CHECK_NUMBER = '전화번호를 다시 확인해 주세요';
/** 비즈노는 로그인하지 않으면 뒷자리를 `***`로 가린다. 숫자가 모자란 것과 달리, 다시 적을 것이 아니라 다른 곳에서 찾아야 한다. */
const MASKED_NUMBER = '뒷자리가 가려진 번호예요';

/** 적은 글을 정본 꼴 번호로 바꾼다. 꼴이 틀리면 null이다. */
export function phoneNumberOf(text: string): string | null {
  const parsed = phoneNumberInputSchema.safeParse(text.trim());
  return parsed.success ? parsed.data : null;
}

/** 칸의 오류 글이다. 맞으면 없다. */
export function phoneNumberError(text: string): string | undefined {
  if (phoneNumberOf(text) !== null) return undefined;
  return /[*＊]/u.test(text) ? MASKED_NUMBER : CHECK_NUMBER;
}
