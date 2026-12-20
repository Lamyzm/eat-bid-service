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

/**
 * 결과 칩이 고르는 값이다. `before-opening`(개찰 전)은 서버 결과 말이 아니라 응답의 개찰 전 줄(`beforeOpening`)을 고르는 화면 값이라 서버에
 * 결과 조건으로 보내지 않는다(#1113).
 */
export type MyLedgerResultFilter = MyAuctionLedgerResult | 'before-opening';

/** 장부 조건이다. 달이 null이면 서버 시계의 이번 KST 달이고, 빈 사업장 배열은 계정의 모든 사업장이다. */
export interface MyLedgerConditions {
  readonly month: string | null;
  readonly businessIds: readonly string[];
  readonly result: MyLedgerResultFilter | null;
}

export type MyLedgerRead =
  | { readonly kind: 'ledger'; readonly response: MyAuctionLedgerV1Response }
  // 이 계정의 사업장이 아닌 `businessId`이거나 계정 초기화 전이다. 화면은 권한 없음으로 말한다.
  | { readonly kind: 'forbidden' };

export type MyAreaAwardsRead =
  | { readonly kind: 'awards'; readonly response: MyAreaAwardsV1Response }
  | { readonly kind: 'forbidden' };

function ledgerConditionQuery(conditions: Omit<MyLedgerConditions, 'result'>) {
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
    /** 지난 줄의 이용권 전 값을 묻는가. 기본은 묻는다 — 옛 server의 400에서만 끄고 다시 읽는다. */
    readonly beforePass?: boolean;
    /** 지난 줄의 다시 계산한 값(PDR-0034)을 묻는가. 기본은 묻는다 — 옛 server의 400에서만 끄고 다시 읽는다. */
    readonly replay?: boolean;
  }
): Promise<MyLedgerRead> {
  const operation = myAuctionLedgerV1Operations.getMyAuctionLedger;
  const { result } = input.conditions;
  const firstPage = input.cursor === undefined && input.ids === undefined;
  const beforePass = input.beforePass !== false;
  const replay = input.replay !== false;
  const include = [
    ...(firstPage ? (['before-opening', 'opening-day'] as const) : []),
    ...(beforePass ? (['before-pass'] as const) : []),
    ...(replay ? (['replay'] as const) : [])
  ];
  const query = operation.querySchema.parse({
    ...ledgerConditionQuery(input.conditions),
    ...(result === null || result === 'before-opening' ? {} : { result }),
    ...(input.cursor === undefined ? {} : { cursor: input.cursor }),
    ...(input.ids === undefined ? {} : { ids: [...input.ids] }),
    // 개찰 전 줄과 머리 개표판 하루(#1143)는 첫 쪽에서만 묻는다. 서버도 쪽 키·다시 읽기 요청에는 싣지 않는다. 지난 줄의 이용권 전
    // 값은 쪽마다 묻는다 — 지난 공고의 eatbid 값은 이용권과 상관없이 보인다(12-14 결정, #1150).
    ...(include.length === 0 ? {} : { include })
  });
  try {
    return {
      kind: 'ledger',
      response: await request({ operation, path: undefined, query, signal: input.signal })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 403) return { kind: 'forbidden' };
    // 배포 중 `before-pass`를 모르는 옛 server는 400이다. 그 몇 분 동안 결과 화면이 실패로 서지 않게 그 칸 없이 다시 읽는다 — 지난
    // 줄의 eatbid 값이 `–`로 보일 뿐이다(#1150, #1119와 같은 길).
    // `replay`를 모르는 옛 server면 그 칸부터 빼고, 그래도 400이면 이용권 전 값도 뺀다.
    if (request.isProblem(error) && error.status === 400 && replay)
      return await getMyLedgerWith(request, { ...input, replay: false });
    if (request.isProblem(error) && error.status === 400 && beforePass)
      return await getMyLedgerWith(request, { ...input, beforePass: false });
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
    readonly cursor?: string;
    readonly signal?: AbortSignal;
  }
): Promise<MyAreaAwardsRead> {
  const operation = myAreaAwardsV1Operations.listMyAreaAwards;
  const query = operation.querySchema.parse({
    ...(input.businessIds.length === 0 ? {} : { businessId: [...input.businessIds] }),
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
