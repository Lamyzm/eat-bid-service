/**
 * @module 책임: 운영 설정 칸에 적은 글을 저장할 명령 값으로 바꾸는 판정(비었음·맞음·틀린 칸과 그 글)과 고객 쪽 줄 미리보기 글을 소유한다(#401).
 *
 * 꼴 규칙은 계약의 `phoneNumberInputSchema`·`bankAccountSchema`가 정한다. 여기서는 그 결과를 칸마다의 상태로 나눌 뿐 규칙을 다시
 * 선언하지 않는다.
 */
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

export type BankFieldKey = keyof BankFields;

export const BANK_FIELD_KEYS: readonly BankFieldKey[] = ['bankName', 'accountNumber', 'accountHolder'];

/** 칸이 비었을 때 글이다. 일부만 적은 계좌는 입금할 수 없는 반쪽이라 빈 칸마다 적어 달라고 한다. */
const MISSING_TEXT: Readonly<Record<BankFieldKey, string>> = {
  bankName: '은행을 적어 주세요.',
  accountNumber: '계좌번호를 적어 주세요.',
  accountHolder: '예금주를 적어 주세요.'
};

/** 적었지만 계약 꼴에 맞지 않을 때 글이다. 길이는 입력 칸의 maxLength가 먼저 막으므로 남는 틀림은 계좌번호 꼴이다. */
const MALFORMED_TEXT: Readonly<Record<BankFieldKey, string>> = {
  bankName: '은행을 다시 확인해 주세요.',
  accountNumber: '계좌번호는 숫자와 -만 적어 주세요.',
  accountHolder: '예금주를 다시 확인해 주세요.'
};

export type BankErrors = Readonly<Partial<Record<BankFieldKey, string>>>;

/** 세 칸이 모두 비면 계좌를 지운다. */
export type BankDraft =
  | { readonly kind: 'empty' }
  | { readonly kind: 'valid'; readonly value: BankAccount }
  | { readonly kind: 'invalid'; readonly errors: BankErrors };

function isBankFieldKey(key: unknown): key is BankFieldKey {
  return typeof key === 'string' && (BANK_FIELD_KEYS as readonly string[]).includes(key);
}

export function bankDraft(fields: BankFields): BankDraft {
  const trimmed: BankFields = {
    bankName: fields.bankName.trim(),
    accountNumber: fields.accountNumber.trim(),
    accountHolder: fields.accountHolder.trim()
  };
  const missing = BANK_FIELD_KEYS.filter((key) => trimmed[key] === '');
  if (missing.length === BANK_FIELD_KEYS.length) return { kind: 'empty' };
  if (missing.length > 0) {
    return {
      kind: 'invalid',
      errors: Object.fromEntries(missing.map((key) => [key, MISSING_TEXT[key]]))
    };
  }
  const parsed = bankAccountSchema.safeParse(trimmed);
  if (parsed.success) return { kind: 'valid', value: parsed.data };
  const errors: Partial<Record<BankFieldKey, string>> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if (isBankFieldKey(key)) errors[key] = MALFORMED_TEXT[key];
  }
  return { kind: 'invalid', errors };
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
