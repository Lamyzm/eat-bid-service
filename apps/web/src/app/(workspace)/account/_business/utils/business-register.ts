/**
 * @module 책임: `사업장 추가` 칸의 판정 — 적는 동안의 표기, 보낼 번호, 오류 글, 확장이 주소 조각에 실어 보낸 번호 읽기, 등록 실패 글 — 을
 * 소유한다(#401·#417·#1250).
 */
import {
  maxRegisteredBusinesses,
  registerMyBusinessCommandSchema
} from '@eatbid/contracts/api/v1/me';

import { isRegisteredBusinessConflictError } from '@/api/account';

const DIGITS = 10;

/** 적는 동안 숫자만 남겨 `000-00-00000` 꼴로 끊는다. 열 자리를 넘는 글자는 버린다. */
export function typedBusinessNumber(text: string): string {
  const digits = text.replace(/\D/gu, '').slice(0, DIGITS);
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5)]
    .filter((part) => part !== '')
    .join('-');
}

/**
 * 보낼 번호다. 꼴의 권위는 계약 command 하나다 — 화면이 자체 정규식을 만들면 서버가 받는 값과 화면이 통과시킨 값이 갈라진다. 이 검사는 오타를 거를 뿐
 * 실재하는 사업자인지는 말하지 않는다.
 */
export function businessNumberOf(text: string): string | null {
  const parsed = registerMyBusinessCommandSchema.safeParse({ businessNumber: text.trim() });
  return parsed.success ? parsed.data.businessNumber : null;
}

/** 자릿수가 모자란 것과, 열 자리를 다 적었지만 검증 숫자가 맞지 않는 것(오타)은 할 일이 달라 글도 다르다. */
export function businessNumberError(text: string): string | undefined {
  if (businessNumberOf(text) !== null) return undefined;
  return text.replace(/\D/gu, '').length < DIGITS
    ? '숫자 10자리를 모두 적어 주세요'
    : '사업자등록번호를 다시 확인해 주세요';
}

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
