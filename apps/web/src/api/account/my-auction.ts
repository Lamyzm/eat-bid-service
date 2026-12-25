/**
 * @module 책임: 공고 하나에 계정의 사업장마다 값 칸(`getMyAuctionBidValues`)과 결과(`getMyAuctionOutcome`)를 계약 경로로 읽고, 없는 공고를
 * 예외가 아닌 결과 값으로 돌려준다.
 */
import {
  myAuctionV1Operations,
  type MyAuctionBidValuesV1Response,
  type MyAuctionOutcomeV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

export interface MyAuctionInput {
  readonly auctionId: string;
  readonly signal?: AbortSignal;
}

/** 값 칸은 열린 공고가 아니면 서버가 `not-open`으로 답하므로 예상된 실패가 없다. 그 밖의 실패는 던진다. */
export async function getMyAuctionBidValuesWith(
  request: ContractRequest,
  input: MyAuctionInput
): Promise<MyAuctionBidValuesV1Response> {
  return await request({
    operation: myAuctionV1Operations.getMyAuctionBidValues,
    path: { auctionId: input.auctionId },
    // 사업장마다 이번 달 선정과 모델별 값·성적도 받는다(ADR 0124). 열어야 정해지는 값은 계산 전과 따로 받는다(ADR 0142).
    query: { include: ['value-models', 'not-opened'] },
    signal: input.signal
  });
}

/**
 * 결과는 없는 공고만 404다. 공고 상세는 공고 조회가 먼저 없는 공고를 가르므로 여기의 404는 공고가 그 사이 사라진 드문 경우라 값으로
 * 돌려주고, 화면이 결과 칸만 비운다.
 */
export type MyAuctionOutcomeRead =
  | { readonly kind: 'outcome'; readonly response: MyAuctionOutcomeV1Response }
  | { readonly kind: 'not-found' };

export async function getMyAuctionOutcomeWith(
  request: ContractRequest,
  input: MyAuctionInput & {
    readonly beforePass?: boolean;
    /** 개찰 전과 명단이 나오기 전에 사업장마다 넣은 값과 eatbid 값도 묻는다. */
    readonly beforeOpening?: boolean;
  }
): Promise<MyAuctionOutcomeRead> {
  const beforePass = input.beforePass !== false;
  try {
    const response = await request({
      operation: myAuctionV1Operations.getMyAuctionOutcome,
      path: { auctionId: input.auctionId },
      // 이용권이 없던 달의 지난 공고에도 그때 미리 계산해 둔 eatbid 값을 받는다(12-14 결정, #1150).
      query: beforePass
        ? {
            include: input.beforeOpening
              ? (['before-pass', 'before-opening'] as const).slice()
              : ['before-pass' as const]
          }
        : undefined,
      signal: input.signal
    });
    return { kind: 'outcome', response };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    // 배포 중 `before-pass`를 모르는 옛 server는 400이다. 결과 칸이 실패로 서지 않게 그 칸 없이 다시 읽는다(#1150, #1119와 같은 길).
    if (request.isProblem(error) && error.status === 400 && beforePass)
      return await getMyAuctionOutcomeWith(request, { ...input, beforePass: false });
    throw error;
  }
}
