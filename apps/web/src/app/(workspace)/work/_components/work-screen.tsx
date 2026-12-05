/**
 * @module 책임: 넣을 공고의 화면 상태(목록·관심 지역 미확인·사업장 없음·둘러볼 업체 없음·권한 없음·조회 실패)를 하나씩 그린다.
 * 상태마다 사용자가 할 일이 다르므로 같은 빈 화면으로 합치지 않는다. 운영자 업체 막대는 어느 상태에서나 제목 줄에 둔다 — 업체를
 * 잘못 골라 빈 상태가 나와도 다른 업체로 바로 옮겨야 한다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/shared/ui/empty-state';

import { WorkBoard } from '../_bid-values/components/work-board';
import type { WorkView } from '../load-work-page';
import { WorkFrame } from './work-frame';

function Notice({ title, action }: { readonly title: string; readonly action?: ReactNode }) {
  return <EmptyState title={title} action={action} />;
}

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

export function WorkScreen({
  view,
  tools = null,
  line = null
}: {
  readonly view: WorkView;
  /** 운영자 업체 막대다. */
  readonly tools?: ReactNode;
  /** 둘러보는 업체 한 줄이다. */
  readonly line?: ReactNode;
}) {
  if (view.kind === 'forbidden')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice title='이 화면을 볼 권한이 없어요.' />
      </WorkFrame>
    );
  if (view.kind === 'failed')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice title='넣을 공고를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.' />
      </WorkFrame>
    );
  if (view.kind === 'firm-not-found')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice title='그런 업체를 찾지 못했어요. 업체 검색에서 다시 고르세요.' />
      </WorkFrame>
    );
  if (view.kind === 'region-unconfirmed') {
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice
          title='관심 지역을 먼저 정하세요.'
          action={
            <Link href='/setup#region-preference' className={linkClass}>
              내 지역 칸으로 가기
            </Link>
          }
        />
      </WorkFrame>
    );
  }
  if (view.kind === 'no-business') {
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice
          title='등록한 사업장이 없어요.'
          action={
            <Link href='/setup' className={linkClass}>
              사업장 등록하기
            </Link>
          }
        />
      </WorkFrame>
    );
  }
  return (
    <WorkFrame stamp={`${view.asOfText} 기준`} tools={tools} line={line}>
      <WorkBoard board={view} />
    </WorkFrame>
  );
}
