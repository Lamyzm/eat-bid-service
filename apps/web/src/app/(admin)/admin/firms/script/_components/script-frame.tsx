/** @module 책임: 통화 대본 화면과 그 뼈대가 함께 쓰는 틀과 제목 줄을 정한다. 인쇄할 때는 제목 줄을 걷고 대본만 남긴다(#1693). */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { CALL_LIST_ROUTE } from '@/routing/admin';
import { buttonVariants } from '@/shared/ui/button';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function ScriptFrame({
  titleId,
  editing = false,
  actions,
  children
}: {
  readonly titleId: string;
  /** 고치는 동안에는 나가는 길을 `저장`과 `그만두기`로만 둔다. */
  readonly editing?: boolean;
  /** 대본을 보는 동안의 단추다. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame
      width='panels'
      labelledBy={titleId}
      slot='admin-call-script'
      className='gap-3 pt-5 lg:pt-5 print:block print:p-0'
    >
      <div className='print:hidden'>
        <PageHeader
          id={titleId}
          title='통화 대본'
          aside={
            editing ? null : (
              <div className='flex items-center gap-2'>
                <Link
                  href={CALL_LIST_ROUTE}
                  className={buttonVariants({ variant: 'ghost', className: 'h-11' })}
                >
                  전화할 곳으로
                </Link>
                {actions}
              </div>
            )
          }
        />
      </div>
      {children}
    </PageFrame>
  );
}
