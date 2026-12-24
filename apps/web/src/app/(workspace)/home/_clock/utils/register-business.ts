/** @module 책임: 홈에서 첫 사업장을 넣을 때의 사업자등록번호 꼴 판정과 등록 실패 글을 정한다. 말은 내 계정의 `사업장 추가`와 같다. */
import { registerMyBusinessCommandSchema } from '@eatbid/contracts/api/v1/me';

import { isRegisteredBusinessConflictError } from '@/api/account';

/** 계약이 받는 열 자리 번호다. `123-45-67890`처럼 줄표가 있어도 받는다. */
export function businessNumberOf(text: string): string | null {
  const parsed = registerMyBusinessCommandSchema.safeParse({ businessNumber: text.trim() });
  return parsed.success ? parsed.data.businessNumber : null;
}

export function businessNumberError(text: string): string | undefined {
  return businessNumberOf(text) === null
    ? '숫자 열 자리 사업자등록번호를 확인해 주세요.'
    : undefined;
}

export function registerFailureText(error: unknown): string {
  return isRegisteredBusinessConflictError(error)
    ? '이미 등록된 사업장이거나 등록할 수 있는 수를 넘었어요.'
    : '등록하지 못했어요. 다시 시도해 주세요.';
}
