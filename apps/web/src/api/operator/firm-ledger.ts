/** @module 책임: 운영자 업체 장부 operation을 계약 query로 호출하고, 권한 없음·없는 업체를 예외가 아닌 결과 값으로 돌려준다(#403). */
import {
  operatorFirmLedgerV1Operations,
  type OperatorFirmLedgerV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 403은 운영자가 아닌 계정이 주소에 업체를 적은 경우라 장애가 아니다. 404는 주소의 업체 번호가 eaT 업체에 없는 경우다. 둘 다 화면이
 * 할 말이 따로 있어 값으로 돌려준다. 그 밖의 실패는 던져 화면의 실패 갈래가 다룬다.
 */
export type OperatorFirmLedgerRead =
  | { readonly kind: 'ledger'; readonly response: OperatorFirmLedgerV1Response }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'not-found' };

export interface OperatorFirmLedgerInput {
  readonly supplierPartyId: string;
  /** KST 달(`2026-01`)이다. 두 달을 모두 포함하고 12달을 넘기지 않는다. */
  readonly fromMonth: string;
  readonly throughMonth: string;
  /** `skip`이면 서버가 계산식 값을 셈하지 않아 빨리 답한다. 그 값을 쓰지 않는 화면이 보낸다. */
  readonly formula?: 'skip';
  readonly signal?: AbortSignal;
}

export async function getOperatorFirmLedgerWith(
  request: ContractRequest,
  input: OperatorFirmLedgerInput
): Promise<OperatorFirmLedgerRead> {
  try {
    const response = await request({
      operation: operatorFirmLedgerV1Operations.getOperatorFirmLedger,
      path: { supplierPartyId: input.supplierPartyId },
      query: {
        fromMonth: input.fromMonth,
        throughMonth: input.throughMonth,
        ...(input.formula === undefined ? {} : { formula: input.formula })
      },
      signal: input.signal
    });
    return { kind: 'ledger', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
