/**
 * @module 책임: 목록 한 줄의 할 일 칸을 그린다. 한 번 누름으로 연장하거나 취소할 수 있으면 그 단추이고, 아직 켜지 않았거나 기간과 사유를
 * 골라야 하는 고객은 고객 화면으로 가는 링크다(admin-area §7). 표와 좁은 화면 카드가 같은 칸을 쓴다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorAccountPass, OperatorCustomerSummary } from '@/api/operator';
import { ExtendButton } from '@/app/(admin)/admin/customers/_components/extend-button';
import { TwoLines } from '@/app/(admin)/admin/customers/_components/two-lines';
import { extendActionOf } from '@/app/(admin)/admin/customers/_utils/extension-plan';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

import { lastUnrepeatableText } from '../utils/last-period';

/** 목록 화면의 제목이다. 연장을 취소한 뒤 단추가 링크로 바뀌면 초점이 여기로 온다. */
export const LIST_HEADING_ID = 'customers-title';

interface ExtendCellProps {
  readonly customer: OperatorCustomerSummary;
  readonly name: string;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
  /** 일괄 연장을 보내는 중이라 이 줄에서 또 연장하지 못하게 막는다. */
  readonly blocked: boolean;
  /** 이 줄에서 연장이나 취소를 보내는 순간 부른다. */
  readonly onStart: () => void;
  /** 연장이 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. 부르는 쪽이 이 줄의 자리를 지킨다. */
  readonly onExtended: (accountPass: OperatorAccountPass) => void;
}

export function ExtendCell({ customer, ...shared }: ExtendCellProps) {
  const action = extendActionOf(customer, shared.today);
  if (action === null) return <CustomerLink customer={customer} name={shared.name} />;
  return (
    <ExtendButton {...shared} target={customer} action={action} fallbackFocusId={LIST_HEADING_ID} />
  );
}

/** 켤 계정이거나, 지난번이 날짜 지정·시범·무료라 기간과 사유를 골라야 하는 고객이다. */
function CustomerLink({ customer, name }: Pick<ExtendCellProps, 'customer' | 'name'>) {
  const off = customer.pass.state === 'none';
  const lastText = lastUnrepeatableText(customer);
  return (
    <Link
      href={buildCustomerRoute(customer.workspaceId)}
      // 접근 가능한 이름은 보이는 글로 시작해야 음성 명령으로 누를 수 있다(label-in-name).
      aria-label={off ? `계정 켜기 ${name}` : `연장 지난번 ${lastText} ${name}`}
      className={cn(
        buttonVariants({ variant: off ? 'default' : 'outline' }),
        'h-12 w-full px-1.5 text-control'
      )}
    >
      {off ? '계정 켜기' : <TwoLines first='연장' second={`지난번 ${lastText}`} />}
    </Link>
  );
}
