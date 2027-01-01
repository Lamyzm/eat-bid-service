/**
 * @module 책임: 목록 한 줄의 맡은 지역을 그린다(#1600). 이용 중인데 지역이 없으면 `지역 없음`이 그 고객을 고른 자리 화면을 연다.
 * 표는 열 머리글이 맡은 지역이라고 말하고, 머리글이 없는 카드는 앞에 적는다.
 */
import Link from 'next/link';

import type { OperatorCustomerSummary } from '@/api/operator';
import { buildSeatRoute } from '@/routing/admin';

import { rowAreasOf } from '../utils/present-row';

export function AreaCell({
  customer,
  name,
  labeled = false
}: {
  readonly customer: OperatorCustomerSummary;
  readonly name: string;
  /** 머리글이 없는 자리에서 켠다. 지역 앞에 `맡은 지역`을 적고, 할 말이 없는 고객은 줄째 뺀다. */
  readonly labeled?: boolean;
}) {
  const areas = rowAreasOf(customer);
  if (areas.kind === 'none' && labeled) return null;
  return (
    <span className='flex items-center gap-1.5 text-control leading-snug break-keep'>
      {labeled ? <span className='text-label text-ink-2'>맡은 지역</span> : null}
      {areas.kind === 'none' ? <span className='text-ink-3'>–</span> : null}
      {areas.kind === 'areas' ? (
        // 이름과 나머지 수 사이에서만 줄을 바꾼다. 좁은 표에서는 두 줄이 되고 옆 열로 넘치지 않는다.
        <span>
          <span className='whitespace-nowrap'>{areas.first}</span>{' '}
          <span className='whitespace-nowrap text-ink-3'>{areas.rest}</span>
        </span>
      ) : null}
      {areas.kind === 'missing' ? (
        <Link
          href={buildSeatRoute({ workspaceId: customer.workspaceId })}
          // 글은 한 줄이어도 누르는 자리는 44px이다.
          className='relative font-bold whitespace-nowrap text-caution underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3 hover:decoration-2'
        >
          지역 없음<span className='sr-only'> {name} 맡은 지역 정하기</span>
        </Link>
      ) : null}
    </span>
  );
}
