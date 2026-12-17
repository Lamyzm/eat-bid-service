/**
 * @module 책임: 설정 화면 등록 칸의 판정 — 비울 수 있는 사업자등록번호 칸의 꼴 판정, 전화번호 칸 판정, 보낼 것이 있는가와, 등록·전화번호 저장 중 어디서 멈췄는지에 따른
 * 실패 글 — 을 소유한다(#401·#417).
 */
import { isRegisteredBusinessConflictError } from '@/api/account';

import {
  checkBusinessNumberInput,
  type BusinessNumberCheck
} from '../_model/registered-business-view';
import { contactPhoneChange } from './contact-phone-input';

const PHONE_INVALID_TEXT = '전화번호를 010-1234-5678처럼 적어 주세요.';

/** 꼴 판정은 계약 Zod를 쓰는 순수 함수가 정한다. 사업자등록번호는 비우면 등록하지 않는 선택 칸이라 빈 글은 null이다. */
export function checkOptionalBusinessNumber(text: string): BusinessNumberCheck | null {
  return text.trim() === '' ? null : checkBusinessNumberInput(text);
}

/** 사업자등록번호 칸의 오류 글이다. 비었거나 맞으면 없다. */
export function businessNumberError(text: string): string | undefined {
  const business = checkOptionalBusinessNumber(text);
  return business !== null && !business.ok ? business.message : undefined;
}

/** 전화번호 칸의 오류 글이다. 저장된 번호와 견줘 꼴이 틀린 새 번호일 때만 있다. */
export function contactPhoneError(text: string, savedPhone: string | null): string | undefined {
  return contactPhoneChange(text, savedPhone).kind === 'invalid' ? PHONE_INVALID_TEXT : undefined;
}

/** 보낼 것이 있는가다. 둘 다 비었거나 전화번호가 저장된 번호와 같으면 `등록`은 꺼진다. */
export function hasRegisterWork(
  values: { readonly businessNumber: string; readonly phone: string },
  savedPhone: string | null
): boolean {
  return (
    values.businessNumber.trim() !== '' ||
    contactPhoneChange(values.phone, savedPhone).kind !== 'unchanged'
  );
}

/** 등록과 전화번호 저장 중 어디서 멈췄는지 가른다. 사업장은 등록됐는데 번호만 못 남긴 경우를 같은 글로 덮지 않는다. */
export class ContactPhoneSaveError extends Error {}

export function registerFailureText(error: unknown): string {
  if (error instanceof ContactPhoneSaveError) return '전화번호를 저장하지 못했어요';
  if (isRegisteredBusinessConflictError(error)) {
    return '이미 등록된 사업장이거나 등록할 수 있는 수를 넘었어요.';
  }
  return '등록하지 못했어요. 다시 시도해 주세요.';
}
