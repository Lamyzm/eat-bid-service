/**
 * @module 책임: 고객 한 명의 함께 넣은 고객 판 읽기 상태에서 사업장 한 곳의 몫을 고른다 — 판을 읽은 뒤 등록해 판에 없는 사업장은
 * 실패처럼 다시 읽기를 준다(#707). 사업장 줄은 이 셋 가운데 하나만 보고 그린다.
 */
import type {
  OperatorCustomerSharedCustomersV1Response,
  OperatorSharedBusiness
} from '@/api/operator';

/** 고객 한 명의 함께 넣은 고객 판 읽기 상태다. hook이 이 꼴로 돌려준다. */
export type SharedCustomersState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly board: OperatorCustomerSharedCustomersV1Response;
      /** 판을 읽은 뒤 등록한 사업장은 판에 없다. 그 줄은 다시 읽기를 준다. */
      readonly retry: () => void;
    };

export type SharedBusinessState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly window: OperatorCustomerSharedCustomersV1Response['window'];
      readonly business: OperatorSharedBusiness;
    };

export function sharedBusinessOf(
  read: SharedCustomersState,
  registeredBusinessId: string
): SharedBusinessState {
  if (read.kind !== 'ready') return read;
  const business = read.board.businesses.find(
    (entry) => entry.registeredBusinessId === registeredBusinessId
  );
  if (business === undefined) return { kind: 'failed', retry: read.retry };
  return { kind: 'ready', window: read.board.window, business };
}
