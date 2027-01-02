/**
 * @module 책임: 홈 전국 현황판이 읽는 두 가지 — 공고지역별 건수(getIntakeRegionCounts)와 새 공고·결과가 섞인 목록(listIntakeFeed) — 를 operation 계약으로
 * 검증하고 transport 독립으로 수행한다(#1182). 다시 읽을 때를 정하도록 담은 결과 수집의 시각(`collected`)과 지역 건수에 합친 통합 전 시도(`folded-sidos`)도 함께 묻는다.
 */
import {
  intakeFeedV1Operations,
  intakeRegionsV1Operations,
  type IntakeFeedGroup,
  type IntakeFeedQuery,
  type IntakeFeedV1Response,
  type IntakeRegionsV1Response
} from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

export async function getIntakeRegionCountsWith(
  request: ContractRequest,
  { signal }: { readonly signal?: AbortSignal } = {}
): Promise<IntakeRegionsV1Response> {
  const operation = intakeRegionsV1Operations.getIntakeRegionCounts;
  return await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse({ include: ['collected', 'folded-sidos'] }),
    signal
  });
}

/** 목록에 거는 조건이다. 시도와 시군구는 eaT 공고지역의 code value id다. */
export interface IntakeFeedInput {
  /** 갈래 하나만 볼 때 준다. null이면 새 공고와 결과가 섞인다. */
  readonly kind: IntakeFeedGroup['kind'] | null;
  readonly sido: string | null;
  /** 비면 시도 전체다. */
  readonly sigungus: readonly string[];
}

/** 거르지 않은 전국 목록이다. 칸을 펼친 첫 모습이 읽는다. */
export const WHOLE_FEED: IntakeFeedInput = Object.freeze({ kind: null, sido: null, sigungus: [] });

/** 묶음 하나다. `arrivedAt`은 응답의 글자 그대로 되돌려 보낸다. */
export interface IntakeFeedGroupInput extends IntakeFeedInput {
  readonly kind: IntakeFeedGroup['kind'];
  readonly arrivedAt: string;
}

export interface IntakeFeedPage extends IntakeFeedV1Response {
  /** 이 쪽이 걸린 조건이다. 조건을 바꾸는 동안에는 앞 쪽이 남아 있어, 고른 조건과 다를 수 있다. */
  readonly asked: IntakeFeedInput;
}

function conditions({ kind, sido, sigungus }: IntakeFeedInput): IntakeFeedQuery {
  return {
    ...(kind === null ? {} : { kind }),
    ...(sido === null ? {} : { sido }),
    ...(sigungus.length === 0 ? {} : { sigungu: [...sigungus] })
  };
}

async function readFeed(
  request: ContractRequest,
  query: IntakeFeedQuery,
  signal: AbortSignal | undefined
): Promise<IntakeFeedV1Response> {
  const operation = intakeFeedV1Operations.listIntakeFeed;
  return await request({
    operation,
    path: undefined,
    query: operation.querySchema.parse(query),
    signal
  });
}

/** `before`는 앞 쪽 응답의 값이고 첫 쪽이면 null이다. */
export async function listIntakeFeedWith(
  request: ContractRequest,
  input: IntakeFeedInput,
  { before, signal }: { readonly before: string | null; readonly signal?: AbortSignal }
): Promise<IntakeFeedPage> {
  const asked = { kind: input.kind, sido: input.sido, sigungus: input.sigungus };
  const query: IntakeFeedQuery = {
    ...conditions(input),
    include: ['collected'],
    ...(before === null ? {} : { before })
  };
  return { asked, ...(await readFeed(request, query, signal)) };
}

/** 묶음 하나에서 `after`(공고 id) 뒤의 줄이다. 그사이 묶음이 사라졌으면 null이다. */
export async function listIntakeFeedGroupWith(
  request: ContractRequest,
  { arrivedAt, ...input }: IntakeFeedGroupInput,
  { after, signal }: { readonly after: string; readonly signal?: AbortSignal }
): Promise<IntakeFeedGroup | null> {
  const query = { ...conditions(input), group: arrivedAt, after };
  return (await readFeed(request, query, signal)).groups[0] ?? null;
}
