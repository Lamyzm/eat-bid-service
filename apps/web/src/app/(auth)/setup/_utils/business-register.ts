/**
 * @module 책임: 설정 화면 등록 칸의 판정 — 비울 수 있는 사업자등록번호 칸의 꼴 판정과, 등록·전화번호 저장 중 어디서 멈췄는지에 따른
 * 실패 글 — 을 소유한다(#401·#417).
 */
import { isRegisteredBusinessConflictError } from '@/api/account';

import {
  checkBusinessNumberInput,
  type BusinessNumberCheck
} from '../_model/registered-business-view';

/** 꼴 판정은 계약 Zod를 쓰는 순수 함수가 정한다. 사업자등록번호는 비우면 등록하지 않는 선택 칸이라 빈 글은 null이다. */
export function checkOptionalBusinessNumber(text: string): BusinessNumberCheck | null {
  return text.trim() === '' ? null : checkBusinessNumberInput(text);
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
