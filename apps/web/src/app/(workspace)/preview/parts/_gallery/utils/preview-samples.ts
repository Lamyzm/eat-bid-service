/**
 * @module 책임: 부품 미리보기 화면의 표본(사업장 1·3·12곳, 숫자 카드 값, 날짜 묶음)을 시안 `1797778559-692d`의 예시 값으로 지어 돌려준다.
 * 화면 데이터가 아니라 부품을 눌러 보기 위한 값이라 API를 읽지 않는다.
 */
import type { PickerBusiness } from '@/entities/business-picker/utils/present-business-picker';
import { formatCount } from '@/shared/lib/number-format';
import type { StatBreakdownRow } from '@/shared/ui/stat-cards';

/** 시안 조종판의 사업장 수 셋(1곳·3곳·12곳)이다. 12곳은 실제 3곳에 이름만 있는 예시 9곳을 더한 계정이다. */
export const PREVIEW_BUSINESS_COUNTS = ['1', '3', '12'] as const;
export type PreviewBusinessCount = (typeof PREVIEW_BUSINESS_COUNTS)[number];

const BUSINESSES: readonly PickerBusiness[] = [
  { businessId: '101', name: '청솔푸드', hasRecord: true, placed: true },
  { businessId: '102', name: '동원축산', hasRecord: true },
  { businessId: '103', name: '오뚜기축산', hasRecord: true, placed: true },
  { businessId: '104', name: '부경축산', hasRecord: false },
  { businessId: '105', name: '한빛푸드', hasRecord: false },
  { businessId: '106', name: '대동유통', hasRecord: false },
  { businessId: '107', name: '가람식품', hasRecord: false },
  { businessId: '108', name: '새벽푸드', hasRecord: false },
  { businessId: '109', name: '동해수산', hasRecord: false },
  { businessId: '110', name: '우리농산', hasRecord: false },
  { businessId: '111', name: '명가식품', hasRecord: false },
  { businessId: '112', name: '다온식자재', hasRecord: false }
];

export function previewBusinesses(count: PreviewBusinessCount): readonly PickerBusiness[] {
  return BUSINESSES.slice(0, Number(count));
}

/** 사업장별 숫자 팁의 표본이다. 실제 세 곳만 값이 있고 예시 아홉 곳은 0이다(시안 홈 `per`). */
export function previewBreakdown(
  businesses: readonly PickerBusiness[],
  values: readonly number[]
): readonly StatBreakdownRow[] {
  return businesses.map((business, index) => ({
    key: business.businessId,
    name: business.name,
    value: formatCount(values[index] ?? 0)
  }));
}

/** 날짜 머리 표본 — 시안 홈 타임라인의 11월 23일 앞 사흘이다. */
export const PREVIEW_DAYS = [
  { key: '2026-11-23', title: '오늘 · 11월 23일 월', meta: '내 공고 54건 · 개찰 완료 14', rows: 6 },
  { key: '2026-11-20', title: '11월 20일 금', meta: '내 공고 12건', rows: 4 },
  { key: '2026-11-19', title: '11월 19일 목', meta: '내 공고 9건', rows: 4 }
] as const;

/** 날짜 머리 아래 줄 표본(학교 이름)이다. */
export const PREVIEW_SCHOOLS = [
  '김해삼성초등학교',
  '구산고등학교',
  '범어중학교',
  '신어중학교',
  '김해임호고등학교',
  '장유고등학교'
] as const;
