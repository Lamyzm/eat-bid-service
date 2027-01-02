import type {
  OperatorCallFirm,
  OperatorCallListV1Response,
  OperatorCallScript,
  OperatorCallSheetV1Response
} from '@/api/operator-calls';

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

/** 업체 한 곳의 통화 재료다. `firm`은 그 업체의 통화 줄을, `over`는 나머지를 바꾼다. */
export function callSheet(
  firm: Partial<OperatorCallFirm> = {},
  over: Partial<OperatorCallSheetV1Response> = {}
): OperatorCallSheetV1Response {
  const { asOf, today, me, callers, period, areas } = callListResponse();
  return {
    asOf,
    today,
    me,
    callers,
    period,
    areas,
    firm: callFirm('1', firm),
    place: { at: 1, of: 3 },
    calls: [],
    closestNextRank: null,
    ...over
  };
}

type EndedCall = OperatorCallSheetV1Response['calls'][number];

/** 내가 이틀 전에 걸었지만 받지 않은 통화다. */
export function endedCall(callId: string, over: Partial<EndedCall> = {}): EndedCall {
  return {
    callId,
    principalId: ME,
    startedAt: '2027-01-03T02:50:00Z',
    endedAt: '2027-01-03T03:00:00Z',
    result: 'no-answer',
    difficulties: [],
    noteId: null,
    ...over
  };
}

/** 지어낸 대본이다. 운영에서 쓰는 글은 저장소에 두지 않는다. */
export const callScript: OperatorCallScript = {
  steps: [
    { title: '첫 차례', text: '지어낸 첫 글 {번호 출처}' },
    { title: '둘째 차례', text: '지어낸 둘째 글' }
  ],
  replies: [
    { heard: '지어낸 말 하나', text: '지어낸 답 하나', result: null },
    { heard: '지어낸 말 둘', text: '지어낸 답 둘', result: 'refused' }
  ]
};
