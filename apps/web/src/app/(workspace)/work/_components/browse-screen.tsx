/** @module 책임: 운영자 둘러보기의 상태(목록·업체 없음·권한 없음·조회 실패)를 하나씩 골라 틀에 놓는다. 업체 막대는 어느 상태에서나 남아 다른 업체로 옮길 수 있다. */
import type { ReactNode } from 'react';

import { ForbiddenNotice } from '@/capabilities/account';
import { BrowseLineText } from '@/capabilities/operator-firm-browse';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import type { BrowseView } from '../load-browse';
import { BrowseBoard } from '../_browse/components/browse-board';
import { WorkFrame } from '../_browse/components/work-frame';

export function BrowseScreen({
  view,
  tools
}: {
  readonly view: BrowseView;
  /** 운영자 업체 막대다. */
  readonly tools: ReactNode;
}) {
  return (
    <WorkFrame
      tools={tools}
      line={view.kind === 'browse' ? <BrowseLineText line={view.line} /> : null}
    >
      <BrowseBody view={view} />
    </WorkFrame>
  );
}

function BrowseBody({ view }: { readonly view: BrowseView }) {
  switch (view.kind) {
    case 'forbidden':
      return <ForbiddenNotice />;
    case 'failed':
      return <ReadFailure subject='넣을 공고' />;
    case 'firm-not-found':
      return <EmptyState title='그런 업체를 찾지 못했어요. 업체 검색에서 다시 고르세요.' />;
    case 'browse':
      return <BrowseBoard rows={view.rows} asOf={view.asOf} firmName={view.firmName} />;
  }
}
