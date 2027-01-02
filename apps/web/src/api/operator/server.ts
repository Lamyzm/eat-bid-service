/**
 * @module 책임: RSC가 요청 쿠키로 운영자 고객 목록·고객 한 명·연락처 설정·업체 선택지·최근 본 업체·업체 한 곳 운영 판·업체 장부·확인 대상과 다시 계산한 성적·수집 관제·값 배정 순서·지역과 품목 자리를
 * 읽는다. 운영자 데이터라 캐시하지 않는다.
 */
import 'server-only';

import type {
  OperatorFirmCandidate,
  OperatorFirmPhonesV1Response,
  OperatorFirmSearchV1Response,
  ValueCheckScoreV1Response,
  ValueCheckTargetsV1Response
} from '@eatbid/contracts/api/v1/operator';

import { privateServerRequest } from '../_transport/private-server-request.server';
import { privateServerHeavyRequest } from '../_transport/private-server-request.server';
import {
  getOperatorSeatCustomerWith,
  listOperatorSeatsWith,
  type OperatorSeatCustomerRead,
  type OperatorSeatsRead
} from './account-seats';
import {
  getCollectionBoardWith,
  getCollectionSourceWith,
  type CollectionBoardRead,
  type CollectionSourceRead
} from './collection-monitor';
import { getOperatorContactSettingWith, type OperatorContactSettingRead } from './contact-setting';
import {
  getOperatorCustomerWith,
  listOperatorCustomersWith,
  type OperatorCustomerListInput,
  type OperatorCustomerListRead,
  type OperatorCustomerRead
} from './customers';
import { getOperatorFirmPhonesWith } from './firm-phones';
import { getOperatorFirmWith, type OperatorFirmRead } from './firm-sales';
import {
  getOperatorFirmLedgerWith,
  type OperatorFirmLedgerInput,
  type OperatorFirmLedgerRead
} from './firm-ledger';
import {
  listOperatorRecentFirmsWith,
  searchOperatorFirmsWith,
  type OperatorRecentFirmsRead
} from './firms';
import {
  listOperatorTasksWith,
  type OperatorTaskListInput,
  type OperatorTaskListRead
} from './tasks';
import { getOperatorTrialAccountWith } from './trial-account';
import { getValueCheckScoreWith, listValueCheckTargetsWith } from './value-check';
import {
  FIRST_VALUE_ORDER_PAGE,
  getOperatorValueOrderBoardWith,
  listOperatorValueOrderNoticesWith,
  type OperatorValueOrderBoardInput,
  type OperatorValueOrderBoardRead,
  type OperatorValueOrderNoticesInput,
  type OperatorValueOrderNoticesRead
} from './value-orders';

export type {
  CollectionBoardRead,
  CollectionSourceRead,
  OperatorContactSettingRead,
  OperatorCustomerListRead,
  OperatorCustomerRead,
  OperatorFirmCandidate,
  OperatorFirmPhonesV1Response,
  OperatorFirmSearchV1Response,
  OperatorFirmLedgerRead,
  OperatorFirmRead,
  OperatorRecentFirmsRead,
  OperatorTaskListRead,
  ValueCheckScoreV1Response,
  ValueCheckTargetsV1Response
};

export async function getCollectionBoardFromServer(): Promise<CollectionBoardRead> {
  return await getCollectionBoardWith(privateServerRequest);
}

export async function getCollectionSourceFromServer(
  collectionSourceId: string
): Promise<CollectionSourceRead> {
  return await getCollectionSourceWith(privateServerRequest, { collectionSourceId });
}

export async function listOperatorRecentFirmsFromServer(): Promise<OperatorRecentFirmsRead> {
  return await listOperatorRecentFirmsWith(privateServerRequest);
}

/** 할 일은 화면을 다시 열 때마다 사실에서 다시 만든다(spec §1.2). 캐시하지 않는다. */
export async function listOperatorTasksFromServer(
  input: OperatorTaskListInput
): Promise<OperatorTaskListRead> {
  return await listOperatorTasksWith(privateServerRequest, input);
}

export async function listOperatorCustomersFromServer(
  input: OperatorCustomerListInput
): Promise<OperatorCustomerListRead> {
  return await listOperatorCustomersWith(privateServerRequest, input);
}

export async function getOperatorCustomerFromServer(
  workspaceId: string
): Promise<OperatorCustomerRead> {
  return await getOperatorCustomerWith(privateServerRequest, { workspaceId });
}

/** 고객과 같은 화면을 점검하는 체험 계정의 번호다. 없으면 null이다. */
export async function getOperatorTrialAccountFromServer(): Promise<string | null> {
  return await getOperatorTrialAccountWith(privateServerRequest, {});
}

export async function listOperatorSeatsFromServer(): Promise<OperatorSeatsRead> {
  return await listOperatorSeatsWith(privateServerRequest, {});
}

export async function getOperatorSeatCustomerFromServer(
  workspaceId: string
): Promise<OperatorSeatCustomerRead> {
  return await getOperatorSeatCustomerWith(privateServerRequest, { workspaceId });
}

export async function getOperatorContactSettingFromServer(): Promise<OperatorContactSettingRead> {
  return await getOperatorContactSettingWith(privateServerRequest);
}

/** 업체 한 곳 화면의 운영 판(우리 고객·전화하지 않을 업체·전화번호·점검 사유)이다(#712). */
export async function getOperatorFirmFromServer(
  supplierPartyId: string
): Promise<OperatorFirmRead> {
  return await getOperatorFirmWith(privateServerRequest, { supplierPartyId });
}

/** 업체의 전화번호를 출처마다 읽는다(#1685). */
export async function getOperatorFirmPhonesFromServer(
  supplierPartyId: string
): Promise<OperatorFirmPhonesV1Response> {
  return await getOperatorFirmPhonesWith(privateServerRequest, { supplierPartyId });
}

/** 업체 하나의 장부다. 창은 12달을 넘지 않는다. 사장님 장부와 같은 무거운 조회 예산을 쓴다. */
export async function getOperatorFirmLedgerFromServer(
  input: Omit<OperatorFirmLedgerInput, 'signal'>
): Promise<OperatorFirmLedgerRead> {
  return await getOperatorFirmLedgerWith(privateServerHeavyRequest, input);
}

/** 성적 화면이 같은 사업자번호로 투찰한 업체를 모두 찾을 때 쓴다(#403). 검색 칸과 같은 operation이다. */
export async function searchOperatorFirmsFromServer(
  q: string
): Promise<OperatorFirmSearchV1Response> {
  return await searchOperatorFirmsWith(privateServerRequest, { q });
}

/** 확인 대상 전부와 각 계산 상태다. 상태는 mart build 원장에서 파생하므로 매번 새로 읽는다. */
export async function listValueCheckTargetsFromServer(): Promise<ValueCheckTargetsV1Response> {
  return await listValueCheckTargetsWith(privateServerRequest);
}

/** 범위가 없으면 지난 1년이다(#1041). */
export async function getValueCheckScoreFromServer(
  valueCheckTargetId: string,
  range?: { readonly from: string; readonly to: string }
): Promise<ValueCheckScoreV1Response> {
  return await getValueCheckScoreWith(privateServerRequest, {
    valueCheckTargetId,
    ...(range === undefined ? {} : { range })
  });
}

export async function getOperatorValueOrderBoardFromServer(
  input: OperatorValueOrderBoardInput
): Promise<OperatorValueOrderBoardRead> {
  return await getOperatorValueOrderBoardWith(privateServerRequest, input);
}

/** 공고 탭으로 바로 들어온 주소의 첫 쪽이다. 브라우저 조회와 같은 쪽 크기라야 이어 읽을 자리가 맞는다. */
export async function listFirstOperatorValueOrderNoticesFromServer(
  input: OperatorValueOrderNoticesInput
): Promise<OperatorValueOrderNoticesRead> {
  return await listOperatorValueOrderNoticesWith(privateServerRequest, {
    ...input,
    ...FIRST_VALUE_ORDER_PAGE
  });
}

export { operatorQueryKeys } from './query-keys';
