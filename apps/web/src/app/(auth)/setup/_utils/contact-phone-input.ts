/**
 * @module 책임: 설정 화면 전화번호 칸(선택 입력)에 적은 글을 저장된 번호와 견주어 보낼 명령(그대로·저장·지움·틀림)으로 바꾼다(#401·#417).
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
