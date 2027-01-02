/**
 * @module 책임: 사업자등록번호를 적는 칸의 판정 — 적는 동안의 표기, 보낼 번호, 칸 오류 글 — 을 소유한다. 내 계정의 `사업장 추가`와 운영자가 체험 계정에 번호를
 * 넣는 칸이 함께 쓴다(#401·#417·#1698).
 */
import { registerMyBusinessCommandSchema } from '@eatbid/contracts/api/v1/me';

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
