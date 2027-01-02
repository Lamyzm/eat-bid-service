/**
 * @module 책임: 번호를 얻은 곳마다의 이름, 늘 서는 칸과 번호가 있을 때만 서는 칸, 운영자가 적을 수 있는 출처를 정한다(#1689·#1685).
 */
import type {
  OperatorFirmPhoneSource,
  OperatorFirmPhoneSourceKind,
  SaveOperatorFirmPhoneCommand
} from '@/api/operator';

/** 운영자가 적을 수 있는 출처다. 조달청과 인허가 공개 자료의 번호는 서버만 가져온다. */
export type WrittenSource = SaveOperatorFirmPhoneCommand['source'];

const NAMES: Readonly<Record<Exclude<OperatorFirmPhoneSourceKind, 'other'>, string>> = {
  'procurement-registry': '조달청 등록 정보',
  'food-sales-permit': '인허가 공개 자료',
  bizno: '비즈노',
  'naver-map': '네이버 지도',
  'kakao-map': '카카오맵',
  website: '업체 홈페이지',
  'web-search': '인터넷 검색'
};

/** 칸이 서는 차례다. 서버가 가져온 번호가 앞이고, 그다음이 열어 볼 곳이다. */
export const SOURCE_ORDER = [
  'procurement-registry',
  'food-sales-permit',
  'bizno',
  'naver-map',
  'kakao-map',
  'website',
  'web-search',
  'other'
] as const satisfies readonly OperatorFirmPhoneSourceKind[];

/** 번호가 없어도 늘 서는 칸이다. 나머지는 번호가 있을 때만 선다. */
export const STANDING_SOURCES: ReadonlySet<OperatorFirmPhoneSourceKind> = new Set([
  'procurement-registry',
  'bizno',
  'naver-map',
  'kakao-map'
]);

/** 네 곳에 없을 때 고르는 곳이다. 번호를 적은 것만 칸이 된다. */
export const OTHER_SOURCES = [
  { value: 'website', label: NAMES.website },
  { value: 'web-search', label: NAMES['web-search'] },
  { value: 'other', label: '기타' }
] as const;

export type OtherSourceKind = (typeof OTHER_SOURCES)[number]['value'];

export function phoneSourceText(source: OperatorFirmPhoneSource): string {
  return source.kind === 'other' ? source.text : NAMES[source.kind];
}

/** 칸에 번호를 적을 때 보낼 출처다. 서버만 적는 출처면 null이다. */
export function writtenSourceOf(source: OperatorFirmPhoneSource): WrittenSource | null {
  switch (source.kind) {
    case 'procurement-registry':
    case 'food-sales-permit':
      return null;
    default:
      return source;
  }
}

/** 고르지 않았거나, `기타`를 고르고 어디인지 적지 않았으면 null이다. */
export function otherSourceOf(kind: OtherSourceKind | null, text: string): WrittenSource | null {
  if (kind !== 'other') return kind === null ? null : { kind };
  const written = text.trim();
  return written === '' ? null : { kind, text: written };
}
