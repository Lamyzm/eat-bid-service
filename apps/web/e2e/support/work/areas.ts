/** 넣을 공고 시험의 참가제한지역이다. 공개된 행정구역 이름만 쓰고 코드는 지어낸 것이다. 코드 앞 두 자리가 시도이고 나머지가 `000`이면 그 시도 전체다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { FIXTURE_SIDOS } from '../../../src/app/(workspace)/home/__fixtures__/national-regions';

type EligibilityArea = OpenAuctionFacets['eligibilityAreas'][number]['area'];

export interface WorkSido {
  readonly name: string;
  readonly shapeKeys: (typeof FIXTURE_SIDOS)[number]['shapeKeys'];
  readonly weight: number;
  readonly whole: EligibilityArea;
  readonly sigungus: readonly { readonly area: EligibilityArea; readonly weight: number }[];
}

const two = (value: number) => String(value).padStart(2, '0');

export const WORK_SIDOS: readonly WorkSido[] = FIXTURE_SIDOS.map((entry, index) => {
  const area = (order: number, name: string): EligibilityArea => ({
    codeValueId: `7${two(index + 1)}${two(order)}`,
    code: `${two(index + 11)}${String(order - 1).padStart(3, '0')}`,
    scheme: 'eat:eligibility-area',
    label: `${entry.name}/${name}`
  });
  return {
    name: entry.name,
    shapeKeys: entry.shapeKeys,
    weight: entry.openings,
    whole: area(1, '전체'),
    sigungus: entry.sigungus.map(([, name, weight], order) => ({
      area: area(order + 2, name),
      weight
    }))
  };
});

/** `경남/김해시`처럼 이름으로 찾는다. */
export function workArea(label: string): EligibilityArea {
  const found = WORK_SIDOS.flatMap(({ whole, sigungus }) => [
    whole,
    ...sigungus.map(({ area }) => area)
  ]).find((area) => area.label === label);
  if (found === undefined) throw new Error(`시험 자료에 없는 지역이다: ${label}`);
  return found;
}

/** 지난 1년에는 공고가 있었지만 지금은 마감 전 공고가 하나도 없는 지역이다. 공고 자료에는 나오지 않고 전국 지역에만 있다. */
export const WITHOUT_NOTICES = {
  codeValueId: '79999',
  code: `${workArea('경북/전체').code.slice(0, 2)}990`,
  scheme: 'eat:eligibility-area',
  label: '경북/청송군'
};

export const RECENT_LABELS = [
  '경남/김해시',
  '경남/창원시',
  '경남/양산시',
  '경남/전체',
  '부산/전체',
  '경남/밀양시'
] as const;

/** 최근 1년 동안 넣은 품목이다. 육류 업체다. */
export const RECENT_ITEMS = ['육류', '가금류'] as const;
