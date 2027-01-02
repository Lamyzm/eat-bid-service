/**
 * @module 책임: 번호를 찾는 사람이 맞는 업체인지 견줄 상호, 사업자번호, 지역·품목과 그 업체를 찾는 지도 검색 주소를 만든다(#1689).
 */
import type { OperatorFirmV1Response } from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { areaNames, firmPlaces } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';
import { KAKAO_MAP_SEARCH_BASE, NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';

export interface PhoneSearch {
  /** 명단에서 상호를 읽지 못했으면 null이다. */
  readonly name: string | null;
  /** 하이픈 없는 열 자리다. */
  readonly businessNumber: string | null;
  /** 주로 넣는 지역과 품목이다. 세는 기간 안에 넣은 공고가 없으면 마지막으로 넣은 지역이다. */
  readonly place: string | null;
  /** 찾을 상호가 없으면 비어 있다. */
  readonly maps: readonly { readonly name: string; readonly href: string }[];
}

const MAPS = [
  { name: '네이버 지도', base: NAVER_MAP_SEARCH_BASE },
  { name: '카카오맵', base: KAKAO_MAP_SEARCH_BASE }
] as const;

/** 참가제한지역 이름 `경남/김해시`를 `경남 김해시`로 읽는다. 시도 전체면 시도만 남긴다. */
function regionText(region: string): string {
  return seatAreaText({ code: region, label: region }).replace(/\s*전체$/u, '');
}

/** 상호에서 회사의 꼴을 나타내는 말이다. 지도에는 이 말 없이 올린 가게가 많다. */
const COMPANY_FORMS =
  /주식회사|유한책임회사|유한회사|합자회사|합명회사|(?:농업|어업)회사법인|(?:영농|영어)조합법인|농업법인|[(（](?:주|유|합|농|영)[)）]|㈜/gu;

/** 지도에서 찾을 상호다. 회사 꼴을 빼고 남는 것이 없으면 적힌 상호로 찾는다. */
function searchName(label: string): string {
  const name = label.replace(COMPANY_FORMS, ' ').replace(/\s+/gu, ' ').trim();
  return name === '' ? label : name;
}

/**
 * 지역은 지금 가장 많이 넣는 곳이 먼저다. 시도를 함께 넣어야 `중구`처럼 여러 시에 있는 이름이 다른 시로 가지 않는다.
 */
export function phoneSearchOf(
  { firm, region }: Pick<OperatorFirmV1Response, 'firm' | 'region'>,
  sheet: Pick<OperatorCallSheetV1Response, 'firm' | 'areas'>
): PhoneSearch {
  const { listed } = sheet.firm;
  const names = areaNames(sheet.areas);
  const last = region === null ? null : regionText(region);
  const area = (listed?.mainAreaCodeValueId && names.get(listed.mainAreaCodeValueId)) || last;
  return {
    name: firm.supplierLabel,
    businessNumber: firm.businessNumber,
    place: listed === null ? last : firmPlaces(listed, names).text,
    maps:
      firm.supplierLabel === null
        ? []
        : mapLinks([area, searchName(firm.supplierLabel)].filter((word) => word !== null).join(' '))
  };
}

const mapLinks = (words: string) =>
  MAPS.map(({ name, base }) => ({ name, href: `${base}${encodeURIComponent(words)}` }));
