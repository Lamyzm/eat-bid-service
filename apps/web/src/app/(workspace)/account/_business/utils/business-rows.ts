/**
 * @module 책임: 등록한 사업장과 지난 1년 성적·크롬 확장 연결을 사업장 한 줄로 합친다. 이름은 등록 차례로 정하고 줄은 넣은 공고가 많은 순으로
 * 세운다(#1250).
 */
import type { MyResultPeriodsV1Response, RegisteredBusiness } from '@eatbid/contracts/api/v1/me';

import { businessNumberDisplay } from '@/shared/lib/business-number-display';

import { businessNames, numberedBusiness } from '@/app/(workspace)/account/_utils/business-names';
import {
  connectionText,
  type ConnectionDays
} from '@/app/(workspace)/account/_utils/readiness-view';

export interface BusinessRow {
  readonly businessId: string;
  /** 앞뒤의 법인 꼴을 뗀 이름이다. eaT 명단에 상호가 없으면 등록 차례의 `N번 사업장`이고, 홈·결과·넣을 공고와 같은 이름이다. */
  readonly name: string;
  /** 등록한 그대로의 숫자 열 자리다. 화면 글은 `number`다. */
  readonly businessNumber: string;
  readonly number: string;
  /** 성적이 아직 없는 까닭이다. eaT 명단에서 찾은 사업장은 null이다. */
  readonly status: string | null;
  readonly supplierPartyId: string | null;
  /** 지난 1년의 넣은 공고와 낙찰이다. 못 읽었거나 eaT 명단에서 찾지 못했으면 null이다 — 0건으로 읽지 않는다. */
  readonly figures: { readonly entered: number; readonly won: number } | null;
  readonly connection: string;
  readonly isConnected: boolean;
}

export function businessRows({
  businesses,
  periods,
  connections
}: {
  readonly businesses: readonly RegisteredBusiness[];
  readonly periods: MyResultPeriodsV1Response | null;
  readonly connections: ConnectionDays | null;
}): readonly BusinessRow[] {
  const figures = new Map(
    (periods?.businesses ?? [])
      .filter((business) => business.linked)
      .map(({ businessId, total }) => [businessId, total.figures])
  );
  const names = businessNames(businesses);
  return businesses
    .map((business, index): BusinessRow => {
      const { businessId, supplier } = business;
      const own = figures.get(businessId);
      const day = connections === null ? undefined : (connections.get(businessId) ?? null);
      return {
        businessId,
        name: names.get(businessId) ?? numberedBusiness(index),
        businessNumber: business.businessNumber,
        number: businessNumberDisplay(business.businessNumber),
        status: STATUS_TEXT[supplier.kind],
        supplierPartyId: supplier.kind === 'linked' ? supplier.supplierPartyId : null,
        figures: own === undefined ? null : { entered: own.entered, won: own.won },
        connection: connectionText(day),
        isConnected: day != null
      };
    })
    .toSorted((left, right) => enteredOf(right) - enteredOf(left));
}

/** 찾지 못한 것은 넣은 공고가 없다는 뜻이 아니다. 그 번호로 넣은 공고가 개찰되면 저절로 이어진다(ADR 0032 §7). */
const STATUS_TEXT: Record<RegisteredBusiness['supplier']['kind'], string | null> = {
  linked: null,
  unobserved: '확인 중',
  'evidence-conflict': '담당자가 확인하고 있어요'
};

function enteredOf({ figures }: BusinessRow): number {
  return figures?.entered ?? -1;
}
