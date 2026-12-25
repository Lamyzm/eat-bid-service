/** @module 책임: 오늘 투찰 한 장 operation을 계약 query로 호출하고 운영자 권한 없음·둘러볼 업체 없음을 결과 값으로 돌려준다. */
import {
  myBidBoardV1Operations,
  type MyBidBoardQuery,
  type MyBidBoardV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/**
 * 운영자 권한이 없다는 403은 실패가 아니라 "이 사람에게는 이 화면이 없다"는 상태다. 예외로 두면 화면 전체가 error 경계로
 * 빠지고 호출자가 status 숫자를 다시 세야 한다(추천 투찰가 조회와 같은 이유).
 */
export type MyBidBoardRead =
  | { readonly kind: 'board'; readonly response: MyBidBoardV1Response }
  | { readonly kind: 'forbidden' }
  // 둘러볼 업체(`firm`)가 없다는 404다. 주소의 업체 번호가 틀린 것이지 화면 장애가 아니다.
  | { readonly kind: 'firm-not-found' };

export interface MyBidBoardInput {
  readonly items?: readonly NonNullable<MyBidBoardQuery['items']>[number][];
  readonly itemUnknown?: MyBidBoardQuery['itemUnknown'];
  /** 운영자가 둘러볼 업체의 `supplierPartyId`다. 없으면 등록 사업장과 그 사업장들의 참가제한지역으로 그린다(#251·#419). */
  readonly firm?: string;
  readonly signal?: AbortSignal;
}

export async function getMyBidBoardWith(
  request: ContractRequest,
  input: MyBidBoardInput
): Promise<MyBidBoardRead> {
  const operation = myBidBoardV1Operations.getMyBidBoard;
  // 지역은 query에 없다. 서버가 사업장마다의 eaT 참가제한지역을 읽는다 — 화면이 지역을 보내 남의 시장을 펼치지 못하게 한다.
  // 아침 갱신은 요청할 때만 실린다. 이 query를 모르는 옛 server는 400을 내므로 server 배포 뒤의 web만 보낸다(ADR 0067).
  const query = operation.querySchema.parse({
    ...(input.items === undefined ? {} : { items: [...input.items] }),
    ...(input.itemUnknown === undefined ? {} : { itemUnknown: input.itemUnknown }),
    // 둘러보기도 opt-in query다. 이 query를 모르는 옛 server는 400을 내므로 server 배포 뒤의 web만 보낸다(ADR 0067과 같은 순서).
    // 내 공고는 관심 지역 대신 계정 사업장의 참가제한지역으로 고른다(#222·#419). 둘러보기는 그 업체가 넣은 지역을 서버가 따로 읽으므로
    // 보내지 않는다. 이 query를 모르는 옛 server는 400을 내므로 server(v0.1.120) 배포 뒤의 web만 보낸다.
    ...(input.firm === undefined ? { areaBasis: 'business' } : { firm: input.firm }),
    // 내 공고는 사업장마다 서버가 고른 값 칸을 받는다(#533) — 확장 패널과 같은 판정이라 두 화면이 같은 값을 보인다. 둘러보기는 그
    // 업체가 고객으로 받는 값 칸(`firm-cell`, #963)을 받는다 — 이번 달 맞춤을 따로 옮겨 그리면 운영자가 고객과 다른 값을 본다. 이 값을
    // 모르는 옛 server는 400을 내므로 server 배포 뒤의 web만 보낸다. 둘러보기의 줄은 `eaT에서 열기`가 있어 eaT 공고 id도 받는다(#1438).
    include:
      input.firm === undefined
        ? ['morning-habit', 'business-values']
        : ['firm-cell', 'external-bid-id']
  });
  try {
    return {
      kind: 'board',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    if (input.firm !== undefined && request.isProblem(error) && error.status === 404)
      return { kind: 'firm-not-found' };
    throw error;
  }
}
