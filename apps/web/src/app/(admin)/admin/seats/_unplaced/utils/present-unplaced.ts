/**
 * @module 책임: 이용 중인데 맡은 지역이 없는 고객을 고객 목록에 묻는 조건과, 그 답에서 띠에 적을 이름과 나머지 수를 정한다(#1600). 서버의 로더와
 * 브라우저가 같은 조건으로 묻는다.
 */
import type { OperatorCustomerListRead, OperatorCustomerSummary } from '@/api/operator';
import { customerNo, seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';

/** 고객 목록의 `지역 없음`과 같은 거르기라 두 화면의 수가 같다. 켜지 않았거나 끝난 고객과 점검 계정은 서버가 뺀다. */
export const UNPLACED_QUERY = { state: 'no-area', sort: 'name' } as const;

/**
 * 띠에 이름으로 적는 고객의 끝이다. 긴 상호만 있어도 1366 폭에서 한 줄에 드는 수이고, 나머지는 고객 목록에서 본다. 이름이 같아 번호까지 붙은 고객이 둘이면 조금
 * 넘쳐 옆으로 넘긴다.
 */
export const maxNamedCustomers = 4;

type CustomerList = Extract<OperatorCustomerListRead, { readonly kind: 'customers' }>['response'];

export interface UnplacedName {
  readonly workspaceId: string;
  readonly name: string;
  /** 이름만으로 누구인지 알 수 없을 때만 있는 번호다. 긴 이름을 줄여도 번호는 남도록 이름과 따로 둔다. */
  readonly no: string | null;
}

export interface UnplacedCustomers {
  readonly total: number;
  readonly named: readonly UnplacedName[];
  /** 이름을 적지 못한 고객 수다. */
  readonly restCount: number;
}

export function presentUnplaced({
  items,
  total
}: Pick<CustomerList, 'items' | 'total'>): UnplacedCustomers {
  const shown = items.slice(0, maxNamedCustomers);
  return {
    total,
    named: shown.map((customer) => nameAmong(customer, items)),
    restCount: total - shown.length
  };
}

/** 띠에 적지 않은 고객과 이름이 같아도 번호를 붙인다. 번호가 없으면 하나뿐인 이름으로 읽힌다. */
function nameAmong(
  { workspaceId, name }: OperatorCustomerSummary,
  items: readonly OperatorCustomerSummary[]
): UnplacedName {
  const text = seatCustomerName(name);
  const alike = items.filter((other) => seatCustomerName(other.name) === text).length > 1;
  return {
    workspaceId,
    name: text,
    no: alike || name.kind === 'unnamed' ? customerNo(workspaceId) : null
  };
}
