/**
 * @module 책임: 운영 설정 칸에 적은 글을 저장할 명령 값으로 바꾸는 판정(비었음·맞음·틀림)과 고객 쪽 줄 미리보기 글을 소유한다(#401).
 *
 * 꼴 규칙은 계약의 `phoneNumberInputSchema`·`bankAccountSchema`가 정한다. 여기서는 그 결과를 칸마다의 상태로 나눌 뿐 규칙을 다시
 * 선언하지 않는다.
 */
import { Temporal } from '@eatbid/domain';

import { bankAccountSchema, phoneNumberInputSchema, type BankAccount } from '@/api/operator';

export type PhoneDraft =
  | { readonly kind: 'empty' }
  | { readonly kind: 'valid'; readonly value: string }
  | { readonly kind: 'invalid' };

export function phoneDraft(text: string): PhoneDraft {
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'empty' };
  const parsed = phoneNumberInputSchema.safeParse(trimmed);
  return parsed.success ? { kind: 'valid', value: parsed.data } : { kind: 'invalid' };
}

export interface BankFields {
  readonly bankName: string;
  readonly accountNumber: string;
  readonly accountHolder: string;
}

/** 세 칸이 모두 비면 계좌를 지운다. 일부만 적은 계좌는 입금할 수 없는 반쪽이라 저장하지 않는다. */
export type BankDraft =
  | { readonly kind: 'empty' }
  | { readonly kind: 'valid'; readonly value: BankAccount }
  | { readonly kind: 'partial' }
  | { readonly kind: 'invalid' };

export function bankDraft(fields: BankFields): BankDraft {
  const trimmed = {
    bankName: fields.bankName.trim(),
    accountNumber: fields.accountNumber.trim(),
    accountHolder: fields.accountHolder.trim()
  };
  const filled = Object.values(trimmed).filter((value) => value !== '').length;
  if (filled === 0) return { kind: 'empty' };
  if (filled < 3) return { kind: 'partial' };
  const parsed = bankAccountSchema.safeParse(trimmed);
  return parsed.success ? { kind: 'valid', value: parsed.data } : { kind: 'invalid' };
}

export function bankFieldsOf(account: BankAccount | null): BankFields {
  return account === null
    ? { bankName: '', accountNumber: '', accountHolder: '' }
    : {
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        accountHolder: account.accountHolder
      };
}

/** 고객 쪽 입금 계좌 줄과 같은 꼴이다(state-words `bank`). */
export function bankLineText(account: BankAccount): string {
  return `${account.bankName} ${account.accountNumber} · 예금주 ${account.accountHolder}`;
}

const KST = 'Asia/Seoul';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function savedAtText(instant: string): string {
  const time = Temporal.Instant.from(instant).toZonedDateTimeISO(KST);
  return `${time.year}-${pad(time.month)}-${pad(time.day)} ${pad(time.hour)}:${pad(time.minute)} 저장`;
}
