/**
 * @module 책임: 번호를 찾을 곳마다 그 업체가 바로 나오는 주소를 만든다. 비즈노는 사업자번호로, 지도는 지역과 상호로 연다(#1689·#1685).
 */
import type { OperatorFirmPhoneSourceKind, OperatorFirmV1Response } from '@/api/operator';
import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';
import { areaNames } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import { seatAreaText } from '@/app/(admin)/admin/_utils/seat-names';
import {
  BIZNO_FIRM_BASE,
  KAKAO_MAP_SEARCH_BASE,
  NAVER_MAP_SEARCH_BASE
} from '@/shared/lib/external-urls';

/** 열 수 없는 곳은 빠진다. */
export type PhoneLinks = Partial<Readonly<Record<OperatorFirmPhoneSourceKind, string>>>;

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

/** 지역은 지금 가장 많이 넣는 곳이 먼저다. 시도를 함께 넣어야 `중구`처럼 여러 시에 있는 이름이 다른 시로 가지 않는다. */
export function phoneLinksOf(
  { firm, region }: Pick<OperatorFirmV1Response, 'firm' | 'region'>,
  { listed }: Pick<OperatorCallFirm, 'listed'>,
  areas: OperatorCallListV1Response['areas']
): PhoneLinks {
  const main = listed?.mainAreaCodeValueId;
  const area =
    (main && areaNames(areas).get(main)) || (region === null ? null : regionText(region));
  const words =
    firm.supplierLabel === null
      ? null
      : encodeURIComponent(
          [area, searchName(firm.supplierLabel)].filter((word) => word !== null).join(' ')
        );
  return {
    ...(firm.businessNumber === null ? {} : { bizno: `${BIZNO_FIRM_BASE}${firm.businessNumber}` }),
    ...(words === null
      ? {}
      : {
          'naver-map': `${NAVER_MAP_SEARCH_BASE}${words}`,
          'kakao-map': `${KAKAO_MAP_SEARCH_BASE}${words}`
        })
  };
}
