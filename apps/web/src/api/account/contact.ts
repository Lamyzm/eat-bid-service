/** @module 책임: 내 계정 전화번호 조회·통째 교체와 운영자 연락처 조회를 계약대로 수행하는 transport 독립 함수를 소유한다(#401). */
import {
  myContactV1Operations,
  type MyContactPhoneV1Response,
  type MyOperatorContactV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';
import { mapAccountResourceError } from './account-resource-error';

export async function getMyContactPhoneWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<MyContactPhoneV1Response> {
  try {
    return await request({
      operation: myContactV1Operations.getMyContactPhone,
      path: undefined,
      signal: input.signal
    });
  } catch (error) {
    throw mapAccountResourceError(request, error);
  }
}

/** 부분 갱신이 없어 언제나 최종 값을 보낸다. null은 저장된 번호를 지우라는 확인된 선택이다. */
export async function putMyContactPhoneWith(
  request: ContractRequest,
  input: { readonly phoneNumber: string | null; readonly signal?: AbortSignal }
): Promise<MyContactPhoneV1Response> {
  try {
    return await request({
      operation: myContactV1Operations.putMyContactPhone,
      path: undefined,
      body: { phoneNumber: input.phoneNumber },
      signal: input.signal
    });
  } catch (error) {
    throw mapAccountResourceError(request, error);
  }
}

export async function getMyOperatorContactWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<MyOperatorContactV1Response> {
  try {
    return await request({
      operation: myContactV1Operations.getMyOperatorContact,
      path: undefined,
      signal: input.signal
    });
  } catch (error) {
    throw mapAccountResourceError(request, error);
  }
}
