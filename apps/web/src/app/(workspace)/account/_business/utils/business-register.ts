/**
 * @module 책임: `사업장 추가` 칸이 확장에서 받은 번호를 읽는 일과 등록 실패의 까닭을 가르는 일을 소유한다(#401·#417·#1250). 칸의 표기와 오류 글은
 * `entities/business`가 갖는다.
 */
import { maxRegisteredBusinesses } from '@eatbid/contracts/api/v1/me';

import { isRegisteredBusinessConflictError } from '@/api/account';

const BUSINESS_NUMBER_HASH = 'business-number';

/**
 * 확장 패널의 `사이트에서 사업장 등록`은 eaT에서 읽은 번호를 `/setup#business-number=…`에 실어 연다(확장 `sitePageUrl`, `/account`로 영구 redirect되고
 * 조각은 남는다). 조각(hash)은 서버로 가지 않아 번호가 요청 기록에 남지 않는다. 화면은 그 번호를 칸에 채워 두기만 하고 등록은 사장님이 누른다. 꼴 검사는
 * 칸의 검증이 그대로 하므로 여기서는 글자만 꺼낸다.
 */
export function businessNumberFromHash(hash: string): string | null {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get(BUSINESS_NUMBER_HASH)?.trim();
  return value === undefined || value === '' ? null : value;
}

/**
 * 등록 실패 글이다. 서버의 충돌은 내 계정의 중복과 상한 도달을 가르지 않으므로(ADR 0032 §7), 실패 뒤 다시 읽은 목록에 그 번호가 있는지로 가른다.
 * 목록을 못 읽었으면(null) 둘 다 말한다.
 */
export function registerFailureText(
  error: unknown,
  businessNumber: string | undefined,
  registered: readonly { readonly businessNumber: string }[] | null
): string {
  if (isRegisteredBusinessConflictError(error)) {
    if (registered === null) return '이미 등록된 사업장이거나 등록할 수 있는 수를 넘었어요.';
    return registered.some((business) => business.businessNumber === businessNumber)
      ? '이미 등록된 사업장이에요.'
      : `사업장은 최대 ${maxRegisteredBusinesses}곳까지 등록할 수 있어요.`;
  }
  return '등록하지 못했어요. 다시 시도해 주세요.';
}
