/** @module 책임: 시행일로 고른 개인정보처리방침 하나의 주소를 만든다. 시행 중인 방침의 주소는 늘 `/privacy`다(#1469). */
export type PrivacyEditionRoute = `/privacy/${string}`;

export function buildPrivacyEditionRoute(effectiveDate: string): PrivacyEditionRoute {
  return `/privacy/${encodeURIComponent(effectiveDate)}` as const;
}
