import type { OperatorCallFirm, OperatorCallListV1Response } from '@/api/operator-calls';

import { CHUNCHEON, DAEJEON, NAMHAE, firm } from './firms';

/** 지어낸 담당자 둘이다. 화면을 보는 사람은 `ME`다. */
export const ME = '71';
export const OTHER = '72';
export const TODAY = '2027-01-05';

/** 번호를 적었고 아직 연락하지 않은, 아무도 맡지 않은 대전 김치류 업체다. */
export function callFirm(id: string, over: Partial<OperatorCallFirm> = {}): OperatorCallFirm {
  const listed = firm(id);
  return {
    supplierPartyId: id,
    supplierLabel: listed.supplierLabel,
    listed,
    declined: false,
    phone: {
      phoneNumber: '042-000-0001',
      source: { kind: 'naver-map' },
      confirmedOn: '2027-01-04',
      updatedAt: '2027-01-04T02:00:00Z'
    },
    nextContactOn: null,
    lastContact: null,
    holder: null,
    openCall: null,
    seatCustomers: [],
    seatRecordFirms: [],
    ...over
  };
}

export function callListResponse(
  over: Partial<OperatorCallListV1Response> = {}
): OperatorCallListV1Response {
  return {
    asOf: '2027-01-05T03:00:00Z',
    today: TODAY,
    me: ME,
    callers: [
      { principalId: ME, name: '담당자 1' },
      { principalId: OTHER, name: '담당자 2' }
    ],
    period: { fromKst: '2026-01-01', throughKst: '2026-12-31' },
    areas: [DAEJEON, CHUNCHEON, NAMHAE],
    firms: [callFirm('1')],
    contactedFirms: [],
    ...over
  };
}
