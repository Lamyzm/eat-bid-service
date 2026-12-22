/**
 * @module 책임: 부품 미리보기 화면들의 표본(사업장 1·3·12곳과 긴 이름, 사업장별 숫자, 날짜 묶음)을 시안 `1797778559-692d`의 예시 값으로 지어
 * 돌려준다. 화면 데이터가 아니라 부품을 눌러 보기 위한 값이라 API를 읽지 않는다.
 */
import type { PickerBusiness } from '@/entities/business-picker/utils/present-business-picker';
import { formatCount } from '@/shared/lib/number-format';
import type { StatBreakdownRow } from '@/shared/ui/stat-cards';

/** 시안 조종판의 사업장 수 셋(1곳·3곳·12곳)이다. 12곳은 실제 3곳에 이름만 있는 예시 9곳을 더한 계정이다. */
export const PREVIEW_BUSINESS_COUNTS = ['1', '3', '12'] as const;
export type PreviewBusinessCount = (typeof PREVIEW_BUSINESS_COUNTS)[number];

const NAMES = [
  '청솔푸드',
  '동원축산',
  '오뚜기축산',
  '부경축산',
  '한빛푸드',
  '대동유통',
  '가람식품',
  '새벽푸드',
  '동해수산',
  '우리농산',
  '명가식품',
  '다온식자재'
];

/** `long=1`일 때의 이름이다. eaT 상호는 법인 표기·지점 이름까지 그대로라 길다 — 단추·목록·팁이 잘리지 않는지 본다. */
const LONG_NAMES = [
  '농업회사법인 주식회사 청솔푸드 김해유통센터',
  '(주)동원축산 경남양산지점',
  '오뚜기축산(합) 장유물류센터',
  '부경축산유통 주식회사',
  '한빛푸드시스템 주식회사',
  '대동유통 김해식자재마트',
  '가람식품 농업회사법인(주)',
  '새벽푸드 경남지사',
  '동해수산 수산물유통',
  '우리농산 영농조합법인',
  '명가식품 주식회사',
  '다온식자재 유통'
];

export function previewBusinesses(
  count: PreviewBusinessCount,
  long: boolean
): readonly PickerBusiness[] {
  const names = long ? LONG_NAMES : NAMES;
  return names.slice(0, Number(count)).map((name, index) => ({
    businessId: String(101 + index),
    name,
    hasRecord: index < 3,
    placed: index === 0 || index === 2
  }));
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
  { key: '2026-11-23', title: '오늘 · 11월 23일 월', meta: '내 공고 54건 · 개찰 완료 14', rows: 5 },
  { key: '2026-11-20', title: '11월 20일 금', meta: '내 공고 12건', rows: 4 },
  { key: '2026-11-19', title: '11월 19일 목', meta: '내 공고 9건', rows: 4 }
] as const;

/** 날짜 머리 아래 줄 표본(학교 이름)이다. */
export const PREVIEW_SCHOOLS = [
  '김해삼성초등학교',
  '구산고등학교',
  '범어중학교',
  '신어중학교',
  '김해임호고등학교'
] as const;
