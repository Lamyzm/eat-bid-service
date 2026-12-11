/**
 * @module 책임: 운영자 고객 연락 기록 판 읽기·남기기, 기록 가리기, 고객 목록 줄의 기록 조각 operation을 계약으로 검증하고 transport 독립으로
 * 수행한다(#695).
 */
import {
  operatorNoteV1Operations,
  type AddOperatorNoteCommand,
  type OperatorCustomerNoteMatchesV1Response,
  type OperatorNoteBoardV1Response
} from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';

const operations = operatorNoteV1Operations;

/** 고객 화면이 이미 그 고객을 읽었으므로 404는 그 사이 사라진 경우다. 화면이 실패와 같이 다시 읽기를 준다. */
export type OperatorNoteBoardRead =
  | { readonly kind: 'board'; readonly response: OperatorNoteBoardV1Response }
  | { readonly kind: 'not-found' };

export async function getOperatorCustomerNotesWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly signal?: AbortSignal }
): Promise<OperatorNoteBoardRead> {
  try {
    return {
      kind: 'board',
      response: await request({
        operation: operations.listOperatorCustomerNotes,
        path: { workspaceId: input.workspaceId },
        signal: input.signal
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { kind: 'not-found' };
    throw error;
  }
}

/**
 * 잡힌 날이 그 사이 오늘이 되었거나(자정을 넘긴 탭) 다른 운영자가 날을 바꿔 서버가 400을 내면 `choose-follow-up`이다. 화면이 날 칸 아래
 * 문장으로 다시 고르게 한다. 나머지 실패는 던져 판 안 실패 문장이 받는다.
 */
export type AddOperatorNoteResult =
  | { readonly kind: 'added'; readonly response: OperatorNoteBoardV1Response }
  | { readonly kind: 'choose-follow-up' };

export async function addOperatorCustomerNoteWith(
  request: ContractRequest,
  input: { readonly workspaceId: string; readonly command: AddOperatorNoteCommand }
): Promise<AddOperatorNoteResult> {
  try {
    return {
      kind: 'added',
      response: await request({
        operation: operations.addOperatorCustomerNote,
        path: { workspaceId: input.workspaceId },
        body: input.command
      })
    };
  } catch (error) {
    if (request.isProblem(error) && error.status === 400) return { kind: 'choose-follow-up' };
    throw error;
  }
}

export function retractOperatorNoteWith(
  request: ContractRequest,
  input: { readonly noteId: string }
): Promise<OperatorNoteBoardV1Response> {
  return request({ operation: operations.retractOperatorNote, path: { noteId: input.noteId } });
}

/**
 * 고객 목록 줄의 기록 조각이다. 조각은 줄을 거드는 것이라 404(이 조회를 모르는 옛 서버, 배포 중 잠깐)는 조각 없음으로 읽는다.
 * 나머지 실패는 던지고, 목록 화면은 조각 없이 줄만 그린다.
 */
export async function listOperatorCustomerNoteMatchesWith(
  request: ContractRequest,
  input: { readonly q: string; readonly signal?: AbortSignal }
): Promise<OperatorCustomerNoteMatchesV1Response> {
  try {
    return await request({
      operation: operations.listOperatorCustomerNoteMatches,
      path: undefined,
      query: { q: input.q },
      signal: input.signal
    });
  } catch (error) {
    if (request.isProblem(error) && error.status === 404) return { items: [] };
    throw error;
  }
}
