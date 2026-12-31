/** @module 책임: 자리 창에서 고객 한 명을 설명하는 짧은 글(어느 사업장의 고객인지, 언제 넣었는지)과, 다시 읽은 자리에 그 고객이 있는지 답한다(#1600). */
import type {
  OperatorCustomerName,
  OperatorCustomerSummary,
  OperatorSeatPlace,
  OperatorSeatsV1Response
} from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOfText } from '@/app/(admin)/admin/_utils/pass-dates';

/**
 * 찾은 고객 이름 옆의 글이다. 업체명으로 찾았으면 그 업체를 적어 왜 나왔는지 알게 한다. 이름이 이미 상호면 사업장 수만 적는다.
 */
export function customerHint(customer: OperatorCustomerSummary, q: string): string {
  const { businessCount } = customer;
  if (businessCount === 0) return '사업장 없음';
  const labels = (customer.businesses ?? []).flatMap((business) => business.label ?? []);
  const needle = q.replaceAll(/\s/gu, '');
  const matched = labels.find((label) => label.replaceAll(/\s/gu, '').includes(needle));
  const label = matched ?? labels[0];
  if (label === undefined || customer.name.kind === 'business') return `사업장 ${businessCount}곳`;
  return businessCount === 1 ? label : `${label} 외 ${businessCount - 1}곳`;
}

/** 들어 있는 고객 이름 옆의 글이다. 상호로 부르는 고객의 사업장이 더 있으면 모두 몇 곳인지 적는다. */
export function accountHint(name: OperatorCustomerName): string | null {
  return name.kind === 'business' && name.otherBusinessCount > 0
    ? `사업장 ${name.otherBusinessCount + 1}곳`
    : null;
}

/** 이름이 같은 고객이 둘일 수 있어 자리 창은 고객마다 번호를 함께 적는다. 고객 목록과 같은 꼴이다. */
export function customerNo(workspaceId: string): string {
  return `고객 ${workspaceId}`;
}

export type OccupiedSeats = OperatorSeatsV1Response['occupied'];

export function hasCustomer(
  seats: OccupiedSeats,
  { areaCodeValueId, item, workspaceId }: OperatorSeatPlace & { readonly workspaceId: string }
): boolean {
  return seats.some(
    (seat) =>
      seat.areaCodeValueId === areaCodeValueId &&
      seat.item === item &&
      seat.accounts.some((account) => account.workspaceId === workspaceId)
  );
}

export function hasAccountSeat(seats: OccupiedSeats, accountSeatId: string): boolean {
  return seats.some((seat) =>
    seat.accounts.some((account) => account.accountSeatId === accountSeatId)
  );
}

export function addedText(addedAt: string, asOf: string): string {
  return `${dateText(kstDateOfText(addedAt), kstDateOfText(asOf))} 넣음`;
}
