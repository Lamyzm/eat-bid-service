/**
 * @module 책임: 전화번호를 어디서 찾았는지의 고를 말과 적힌 말을 정하고, 폼에 적은 것을 저장할 출처로 바꾼다(#1689).
 */
import { operatorFirmPhoneSourceSchema, type OperatorFirmPhoneSource } from '@/api/operator';

export type PhoneSourceKind = OperatorFirmPhoneSource['kind'];

/** 고르는 차례다. 공개된 등록 정보가 먼저이고 직접 적는 것이 맨 뒤다. */
export const PHONE_SOURCES: readonly { readonly value: PhoneSourceKind; readonly label: string }[] =
  [
    { value: 'website', label: '업체 홈페이지' },
    { value: 'naver-map', label: '네이버 지도' },
    { value: 'kakao-map', label: '카카오맵' },
    { value: 'web-search', label: '인터넷 검색' },
    { value: 'procurement-registry', label: '조달청 등록 정보' },
    { value: 'other', label: '기타' }
  ];

export function phoneSourceText(source: OperatorFirmPhoneSource): string {
  if (source.kind === 'other') return source.text;
  return PHONE_SOURCES.find(({ value }) => value === source.kind)?.label ?? source.kind;
}

/** 고르지 않았거나, `기타`를 고르고 어디인지 적지 않았으면 null이다. */
export function phoneSourceOf(
  kind: PhoneSourceKind | null,
  text: string
): OperatorFirmPhoneSource | null {
  const parsed = operatorFirmPhoneSourceSchema.safeParse(
    kind === 'other' ? { kind, text } : { kind }
  );
  return parsed.success ? parsed.data : null;
}
