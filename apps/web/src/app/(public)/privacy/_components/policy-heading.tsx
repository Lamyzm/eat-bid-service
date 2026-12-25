/**
 * @module 책임: 방침 화면의 제목과 그 아래 날짜 줄을 그린다. `/privacy`, 시행일로 연 방침, 불러오는 동안의 자리가 같은 높이를 쓴다.
 *
 * 날짜를 제목 옆(`PageHeader`의 `aside`)에 두지 않는다. 휴대폰 폭에서는 글꼴이 도착하는 순간 날짜가 둘째 줄에서 첫 줄로 올라가 아래 글이
 * 모두 움직인다.
 */
import type { ReactNode } from 'react';

import { PageHeader } from '@/shared/ui/page-frame';

export const POLICY_HEADING_ID = 'privacy-title';

export function PolicyHeading({
  title,
  dates
}: {
  readonly title: string;
  readonly dates: ReactNode;
}) {
  return (
    <div className='grid gap-1'>
      <PageHeader id={POLICY_HEADING_ID} title={title} />
      <div className='min-h-5 text-label font-semibold text-ink-3 tabular-nums'>{dates}</div>
    </div>
  );
}
