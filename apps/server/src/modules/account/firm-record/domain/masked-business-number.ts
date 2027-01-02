/** @module 책임: 로그인 없이 열리는 기록에 적을 사업자번호를 가린 꼴로 바꾸는 규칙을 소유한다(ADR 0163). */
const TEN_DIGITS = /^([0-9]{3})([0-9]{2})[0-9]{3}([0-9]{2})$/;

/** 업체가 자기 번호인 것을 알아볼 만큼만 남긴다. 열 자리로 읽히지 않는 관측은 가릴 자리를 몰라 적지 않는다. */
export function maskedBusinessNumber(observed: string): string | null {
  const digits = TEN_DIGITS.exec(observed.replaceAll("-", ""));
  return digits === null ? null : `${digits[1]}-${digits[2]}-***${digits[3]}`;
}
