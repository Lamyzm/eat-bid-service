/** @module 책임: 개찰 예정 공고 수(getIntakeOpenings)를 operation 계약으로 검증하고 transport 독립으로 수행한다(#1243). */
import {
  intakeOpeningsV1Operations,
  type IntakeOpeningsV1Response
} from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

/** 2주 안에 잡힌 개찰이 없으면 서버가 `kind: 'none'`을 준다. 실패가 아니므로 화면이 0건으로 그린다. */
export async function getIntakeOpeningsWith(
  request: ContractRequest,
  input: { readonly signal?: AbortSignal } = {}
): Promise<IntakeOpeningsV1Response> {
  return await request({
    operation: intakeOpeningsV1Operations.getIntakeOpenings,
    path: undefined,
    signal: input.signal
  });
}
