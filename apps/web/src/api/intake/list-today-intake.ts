/** @module 책임: 오늘 수집 조회(listTodayIntake)를 operation 계약 query로 검증하고 transport 독립으로 수행한다(web redesign 05 §5.5). */
import {
  intakeTodayV1Operations,
  type IntakeTodayKind,
  type IntakeTodayV1Response
} from '@eatbid/contracts/api/v1/intake';

import type { ContractRequest } from '../_transport/request-contract';

/** 화면이 고르는 조건이다. `sido`는 eaT 공고지역 시도 code value id, `runId`는 그 회차 줄만 받을 때 쓴다. */
export interface TodayIntakeInput {
  readonly kind: IntakeTodayKind;
  readonly sido: string | null;
  readonly runId?: string | null;
  readonly cursor?: string | null;
  readonly signal?: AbortSignal;
}

/**
 * 400(사라진 cursor)도 던진다. 오늘 줄은 하루 안에서 줄기만 하므로 cursor가 사라지는 일은 날이 바뀐 순간뿐이고, 그때 화면이 할 말은
 * "다시 읽기" 하나라 실패 갈래와 같다. 줄의 `학교 · 품목`을 그리려고 품목 라벨을 늘 함께 청한다(`include=item`). 품목이 없는 줄은 학교만
 * 쓴다.
 */
export async function listTodayIntakeWith(
  request: ContractRequest,
  input: TodayIntakeInput
): Promise<IntakeTodayV1Response> {
  const operation = intakeTodayV1Operations.listTodayIntake;
  const read = (include: 'item' | undefined) =>
    request({
      operation,
      path: undefined,
      query: operation.querySchema.parse({
        kind: input.kind,
        include,
        ...(input.sido === null ? {} : { sido: input.sido }),
        ...(input.runId === undefined || input.runId === null ? {} : { runId: input.runId }),
        ...(input.cursor === undefined || input.cursor === null ? {} : { cursor: input.cursor })
      }),
      signal: input.signal
    });
  // 배포 중 1~2분은 품목 칸을 모르는 옛 서버가 query를 400으로 거부한다. 그때만 칸 없이 한 번 더 청한다 — 줄은 학교만 쓴다(#1107).
  // 사라진 쪽 키의 400은 다시 청해도 400이라 그대로 던진다.
  try {
    return await read('item');
  } catch (error) {
    if (request.isProblem(error) && error.status === 400) return await read(undefined);
    throw error;
  }
}
