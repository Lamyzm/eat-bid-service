/**
 * @module 책임: 업체 한 곳 운영 판 operation 넷(읽기, `전화하지 않을 업체` 표시하기·풀기, 업체 전화번호 적기·지우기)을 계약으로 검증하고 transport
 * 독립으로 수행한다(#712).
 */
import {
  operatorFirmSalesV1Operations,
  type OperatorFirmV1Response,
  type SetOperatorFirmDeclineCommand,
  type SetOperatorFirmPhoneCommand
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorFirmSalesV1Operations;

/**
 * 403은 운영자가 아닌 계정이 주소에 업체를 적은 경우, 404는 주소의 업체 번호가 eaT 업체에 없는 경우다. 둘 다 화면이 할 말이 따로 있어
 * 값으로 돌려준다. 그 밖의 실패는 던져 화면의 실패 갈래가 다룬다.
 */
export type OperatorFirmRead =
  | { readonly kind: 'firm'; readonly response: OperatorFirmV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export async function getOperatorFirmWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly signal?: AbortSignal }
): Promise<OperatorFirmRead> {
  try {
    return {
      kind: 'firm',
      response: await request({
        operation: operations.getOperatorFirm,
        path: { supplierPartyId: input.supplierPartyId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/** 쓰기는 쓴 뒤의 판 전체를 돌려준다. 실패는 던져 판 안 실패 문장이 받는다. */
export function setOperatorFirmDeclineWith(
  request: ContractRequest,
  input: { readonly supplierPartyId: string; readonly command: SetOperatorFirmDeclineCommand }
): Promise<OperatorFirmV1Response> {
  return request({
    operation: operations.setOperatorFirmDecline,
    path: { supplierPartyId: input.supplierPartyId },
    body: input.command
  });
}

/** `changed-meanwhile`은 화면에 보이던 번호를 그사이 다른 운영자가 바꿔 쓰지 않은 것이다. 어느 쪽이든 지금 판을 싣는다. */
export interface OperatorFirmPhoneWrite {
  readonly kind: 'written' | 'changed-meanwhile';
  readonly response: OperatorFirmV1Response;
}

/** 화면에 보이던 번호를 적은 시각이다. 번호가 없는 화면이었으면 null이다. */
type SeenPhone = { readonly seenUpdatedAt: string | null };

const seenQuery = ({ seenUpdatedAt }: SeenPhone) => ({ seen: seenUpdatedAt ?? ('none' as const) });

export async function setOperatorFirmPhoneWith(
  request: ContractRequest,
  input: SeenPhone & {
    readonly supplierPartyId: string;
    readonly command: SetOperatorFirmPhoneCommand;
  }
): Promise<OperatorFirmPhoneWrite> {
  const response = await request({
    operation: operations.setOperatorFirmPhone,
    path: { supplierPartyId: input.supplierPartyId },
    query: seenQuery(input),
    body: input.command
  });
  const written = response.phone?.phoneNumber === input.command.phoneNumber;
  return { kind: written ? 'written' : 'changed-meanwhile', response };
}

export async function clearOperatorFirmPhoneWith(
  request: ContractRequest,
  input: SeenPhone & { readonly supplierPartyId: string }
): Promise<OperatorFirmPhoneWrite> {
  const response = await request({
    operation: operations.clearOperatorFirmPhone,
    path: { supplierPartyId: input.supplierPartyId },
    query: seenQuery(input)
  });
  return { kind: response.phone === null ? 'written' : 'changed-meanwhile', response };
}
