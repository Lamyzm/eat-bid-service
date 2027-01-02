/** @module 책임: 업체 메뉴의 두 화면(`전화할 곳`·`업체 찾기`)을 오가는 주소 탭과, 담은 업체 수를 그린다(#1689). */
'use client';

import { usePathname } from 'next/navigation';

import { CALL_LIST_ROUTE, FIRM_FIND_ROUTE } from '@/routing/admin';
import { groupDigits } from '@/shared/lib/number-format';
import { LinkTabs } from '@/shared/ui/link-tabs';

import { useCallList } from '../_call-list/hooks/use-call-list';

export function FirmsTabs() {
  const pathname = usePathname();
  const state = useCallList();
  return (
    <LinkTabs
      label='업체 화면'
      size='title'
      items={[
        {
          href: CALL_LIST_ROUTE,
          label: '전화할 곳',
          // 읽기 전에도 두 자리를 비워 둔다. 수가 늦게 나오면서 옆 탭을 밀지 않는다.
          count: (
            <span className='min-w-5 tabular-nums'>
              {state.kind === 'ready' ? groupDigits(state.response.firms.length) : ''}
            </span>
          ),
          current: pathname === CALL_LIST_ROUTE
        },
        { href: FIRM_FIND_ROUTE, label: '업체 찾기', current: pathname === FIRM_FIND_ROUTE }
      ]}
    />
  );
}
