/**
 * @module 책임: 고객이나 업체 한 곳의 연락 기록 판을 읽어 읽는 중·실패·판 셋 가운데 한 상태로 돌려주고, 남기기·숨기기가 돌려준 판으로 캐시를
 * 바로 채운다(#695, #712). 판과 고객 화면 오른쪽 칸의 `마지막 연락`·`다시 연락할 날`이 같은 캐시를 나눈다. 이 읽기가 실패해도 화면은 선다.
 */
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  addOperatorNote,
  operatorQueries,
  operatorQueryKeys,
  retractOperatorNote,
  type AddOperatorNoteResult,
  type OperatorFollowUpChoice,
  type OperatorNoteBoardRead,
  type OperatorNoteBoardV1Response,
  type OperatorNoteChannel,
  type OperatorNoteTarget
} from '@/api/operator';
import { operatorCallQueryKeys } from '@/api/operator-calls';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

export type NotesState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'ready'; readonly board: OperatorNoteBoardV1Response };

export function useNotes(target: OperatorNoteTarget): NotesState {
  const read = useQuery(operatorQueries.notes(target));
  // 화면이 이미 그 대상을 읽었으므로 404는 그 사이 사라진 경우다. 실패와 같이 다시 읽기를 준다.
  if (read.isError || read.data?.kind === 'not-found') {
    return { kind: 'failed', retry: () => void read.refetch() };
  }
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', board: read.data.response };
}

export interface AddNoteInput {
  readonly requestId: string;
  readonly channel: OperatorNoteChannel;
  readonly body: string;
  readonly followUp: OperatorFollowUpChoice;
}

/**
 * 응답 판이 곧 남긴 뒤의 판이다. 다시 읽지 않고 캐시를 바꿔, 새 줄과 바뀐 날이 한 번에 보인다. 고객 목록의 기록 조각은 남긴·숨긴 글로
 * 바뀌므로 낡은 조각을 버린다 — 목록으로 돌아가 같은 검색어로 찾으면 새로 읽는다. 업체의 기록이면 통화 목록과 통화 재료의 마지막 연락과 다시 연락할 날도
 * 다시 읽는다(#1689).
 */
function useBoardWriter(target: OperatorNoteTarget) {
  const client = useQueryClient();
  return (board: OperatorNoteBoardV1Response) => {
    const read: OperatorNoteBoardRead = { kind: 'board', response: board };
    client.setQueryData(operatorQueryKeys.notes(target), read);
    if (target.kind === 'customer') {
      void client.invalidateQueries({ queryKey: operatorQueryKeys.customerNoteMatchesAll() });
    } else {
      void client.invalidateQueries({ queryKey: operatorCallQueryKeys.list() });
      void client.invalidateQueries({
        queryKey: operatorCallQueryKeys.sheet(target.supplierPartyId)
      });
    }
  };
}

export function useAddNote(target: OperatorNoteTarget, onAdded: () => void) {
  const client = useQueryClient();
  const write = useBoardWriter(target);
  return useSingleMutation({
    mutationFn: (input: AddNoteInput): Promise<AddOperatorNoteResult> =>
      addOperatorNote(target, input),
    onSuccess: (result) => {
      // 서버가 날을 다시 고르라고 하면 화면이 가진 판이 낡은 것이다(밤새 연 탭, 그 사이 켠 `영업 안 함`). 다시 읽어 지금 날로 바꾼다.
      if (result.kind !== 'added') {
        void client.invalidateQueries({ queryKey: operatorQueryKeys.notes(target) });
        if (target.kind === 'firm') {
          void client.invalidateQueries({
            queryKey: operatorQueryKeys.firm(target.supplierPartyId)
          });
        }
        return;
      }
      write(result.response);
      onAdded();
    }
  });
}

export function useRetractNote(target: OperatorNoteTarget) {
  const write = useBoardWriter(target);
  return useSingleMutation({
    mutationFn: (noteId: string) => retractOperatorNote(noteId),
    onSuccess: write
  });
}
