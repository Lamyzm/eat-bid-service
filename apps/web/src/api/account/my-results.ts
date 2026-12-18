/**
 * @module 책임: 결과 화면의 세 operation(계정 단위 장부·그 바뀐 줄·내 지역 다른 공고)을 계약 query로 호출하고, 남의 사업장(403)을
 * 결과 값으로 돌려준다. 장부와 바뀐 줄이 같은 조건 object를 받아 칩 숫자·목록 줄·바꿔 끼우는 줄이 같은 집합을 말하게 한다.
 */
import {
  myAreaAwardsV1Operations,
  myAuctionLedgerV1Operations,
  type MyAreaAwardsV1Response,
  type MyAuctionLedgerArrivalsV1Response,
  type MyAuctionLedgerResult,
  type MyAuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';

import type { ContractRequest } from '../_transport/request-contract';

/** 장부 조건이다. 달이 null이면 서버 시계의 이번 KST 달이고, 빈 사업장 배열은 계정의 모든 사업장이다. */
export interface MyLedgerConditions {
  readonly month: string | null;
  readonly businessIds: readonly string[];
  readonly result: MyAuctionLedgerResult | null;
  /** 학교 이름·공고번호 찾기 글이다. 없으면 null이다. 칩 건수도 이 글을 따른다(서버 `summary`). */
  readonly q: string | null;
}

export type MyLedgerRead =
  | { readonly kind: 'ledger'; readonly response: MyAuctionLedgerV1Response }
  // 이 계정의 사업장이 아닌 `businessId`이거나 계정 초기화 전이다. 화면은 권한 없음으로 말한다.
  | { readonly kind: 'forbidden' };

export type MyAreaAwardsRead =
  | { readonly kind: 'awards'; readonly response: MyAreaAwardsV1Response }
  | { readonly kind: 'forbidden' };

function ledgerConditionQuery(conditions: Omit<MyLedgerConditions, 'result' | 'q'>) {
  return {
    ...(conditions.month === null ? {} : { month: conditions.month }),
    ...(conditions.businessIds.length === 0 ? {} : { businessId: [...conditions.businessIds] })
  };
}

export async function getMyLedgerWith(
  request: ContractRequest,
  input: {
    readonly conditions: MyLedgerConditions;
    readonly cursor?: string;
    readonly ids?: readonly string[];
    readonly signal?: AbortSignal;
  }
): Promise<MyLedgerRead> {
  const operation = myAuctionLedgerV1Operations.getMyAuctionLedger;
  const query = operation.querySchema.parse({
    ...ledgerConditionQuery(input.conditions),
    ...(input.conditions.result === null ? {} : { result: input.conditions.result }),
    ...(input.conditions.q === null ? {} : { q: input.conditions.q }),
    ...(input.cursor === undefined ? {} : { cursor: input.cursor }),
    ...(input.ids === undefined ? {} : { ids: [...input.ids] })
  });
  try {
    return {
      kind: 'ledger',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}

/**
 * 바뀐 줄은 결과 조건 없이 달·사업장만 실어 묻는다. 결과 칩을 걸어 두었어도 명단 대기 → 하한 위로 바뀐 줄은 받아야 칩 숫자와 머리가
 * 바뀐 사실을 말할 수 있다. 줄 몸은 결과 조건을 실은 다시 읽기(`ids`)로만 받는다.
 */
export async function listMyLedgerArrivalsWith(
  request: ContractRequest,
  input: {
    readonly conditions: MyLedgerConditions;
    readonly sinceBuildId: string;
    readonly signal?: AbortSignal;
  }
): Promise<MyAuctionLedgerArrivalsV1Response> {
  const operation = myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals;
  const query = operation.querySchema.parse({
    ...ledgerConditionQuery(input.conditions),
    sinceBuildId: input.sinceBuildId
  });
  return await request({ operation, path: undefined, query, signal: input.signal });
}

export async function listMyAreaAwardsWith(
  request: ContractRequest,
  input: {
    readonly businessIds: readonly string[];
    readonly q: string | null;
    readonly cursor?: string;
    readonly signal?: AbortSignal;
  }
): Promise<MyAreaAwardsRead> {
  const operation = myAreaAwardsV1Operations.listMyAreaAwards;
  const query = operation.querySchema.parse({
    ...(input.businessIds.length === 0 ? {} : { businessId: [...input.businessIds] }),
    ...(input.q === null ? {} : { q: input.q }),
    ...(input.cursor === undefined ? {} : { cursor: input.cursor })
  });
  try {
    return {
      kind: 'awards',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    throw error;
  }
}
