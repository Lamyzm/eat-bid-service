/** @module 책임: 링크의 값으로 투찰 기록 한 장을 읽고, 링크가 끝난 것과 그 밖의 실패를 가른다(ADR 0163). */
import {
  firmRecordTokenTextSchema,
  firmRecordV1Operations,
  type FirmRecordV1Response
} from '@eatbid/contracts/api/v1/firm-records';

import type { ContractRequest } from '../_transport/request-contract';

/** `closed`는 링크가 없거나 끄거나 기한이 지난 것이다. 서버도 셋을 가르지 않는다. */
export type FirmRecordRead =
  | { readonly kind: 'opened'; readonly response: FirmRecordV1Response }
  | { readonly kind: 'closed' };

export async function getFirmRecordWith(
  request: ContractRequest,
  token: string
): Promise<FirmRecordRead> {
  // 꼴이 다른 값은 서버에 묻지 않는다. 계약의 path 검사가 예외로 바꾸면 링크가 끝났다는 안내 대신 오류 화면이 뜬다.
  if (!firmRecordTokenTextSchema.safeParse(token).success) return { kind: 'closed' };
  try {
    const response = await request({
      operation: firmRecordV1Operations.getFirmRecord,
      path: { token }
    });
    return { kind: 'opened', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'closed' };
    throw error;
  }
}
