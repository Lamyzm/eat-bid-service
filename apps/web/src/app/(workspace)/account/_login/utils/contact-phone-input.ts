/**
 * @module 책임: 로그인과 연락처 칸의 `연락받을 번호`(선택 입력)에 적은 글을 저장된 번호와 견주어 보낼 명령(그대로·저장·지움·틀림)과 칸의 오류 글로
 * 바꾼다(#401·#417).
 *
 * 꼴 규칙은 계약의 `phoneNumberInputSchema`가 정한다. 여기서는 저장된 값과 같으면 보내지 않는다는 판정만 더한다.
 */
import { phoneNumberInputSchema } from '@/api/account';

export type ContactPhoneChange =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'save'; readonly phoneNumber: string | null }
  | { readonly kind: 'invalid' };

export function contactPhoneChange(text: string, saved: string | null): ContactPhoneChange {
  const trimmed = text.trim();
  if (trimmed === '')
    return saved === null ? { kind: 'unchanged' } : { kind: 'save', phoneNumber: null };
  const parsed = phoneNumberInputSchema.safeParse(trimmed);
  if (!parsed.success) return { kind: 'invalid' };
  return parsed.data === saved ? { kind: 'unchanged' } : { kind: 'save', phoneNumber: parsed.data };
}

const PHONE_EMPTY_TEXT = '연락받을 번호를 적어 주세요.';
const PHONE_INVALID_TEXT = '전화번호를 010-1234-5678처럼 적어 주세요.';

/** 전화번호 칸의 오류 글이다. 적은 것도 저장된 것도 없거나, 꼴이 틀린 새 번호일 때만 있다. */
export function contactPhoneError(text: string, savedPhone: string | null): string | undefined {
  if (text.trim() === '' && savedPhone === null) return PHONE_EMPTY_TEXT;
  return contactPhoneChange(text, savedPhone).kind === 'invalid' ? PHONE_INVALID_TEXT : undefined;
}

/** 저장이 끝났을 때의 글이다. 칸을 비워 저장하면 번호를 지운 것이다. */
export function savedText(phoneNumber: string | null): string {
  return phoneNumber === null ? '번호를 삭제했어요' : '저장했어요';
}

/** 저장된 번호의 화면 글이다. */
export function phoneText(phone: string | null): string {
  return phone ?? '없음';
}
