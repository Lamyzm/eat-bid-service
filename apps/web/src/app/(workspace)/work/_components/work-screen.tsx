/**
 * @module 책임: 넣을 공고의 화면 상태(목록·둘러보기·사업장 없음·사업장 지역 모름·둘러볼 업체 없음·권한 없음·조회 실패)를 하나씩 골라 틀 slot에
 * 놓는다. 목록이면 지역을 아직 모르는 사업장을 그 위에 한 줄로 말한다.
 *
 * 상태마다 사용자가 할 일이 다르므로 같은 빈 화면으로 합치지 않는다. 운영자 업체 막대는 어느 상태에서나 틀에 둔다 — 업체를 잘못 골라 빈
 * 상태가 나와도 다른 업체로 바로 옮겨야 한다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import { BrowseLineText } from '@/capabilities/operator-firm-browse';
import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { BrowseBoard } from './browse-board';
import { WorkBoard } from './work-board';
import type { WorkView } from '../load-work-page';
import { CheckingSomeNotice } from './checking-some-notice';
import { WorkFrame } from './work-frame';
import { WorkBoardSkeleton } from './work-screen-skeleton';

function StateBody({
  view,
  scope,
  passLine
}: {
  readonly view: WorkView;
  readonly scope: PrivateWorkspaceScope | null;
  readonly passLine: ReactNode;
}) {
  switch (view.kind) {
    case 'forbidden':
      return <ForbiddenNotice />;
    case 'failed':
      return <ReadFailure subject='넣을 공고' />;
    case 'firm-not-found':
      return <EmptyState title='그런 업체를 찾지 못했어요. 업체 검색에서 다시 고르세요.' />;
    case 'business-checking': {
      // 넣을 지역을 모르는 사업장은 운영자가 지역을 정할 때까지 공고를 추측해 펼치지 않는다(#502 결정 4).
      const copy = customerStateCopy('business.checking');
      return <EmptyState title={copy.title} description={copy.detail[0]} />;
    }
    case 'no-business':
      return <NoBusinessNotice />;
    case 'browse':
      return <BrowseBoard rows={view.rows} asOf={view.asOf} firmName={view.firmName} />;
    case 'ready':
      if (scope === null) return <ReadFailure subject='넣을 공고' />;
      return (
        <>
          {passLine}
          <CheckingSomeNotice businesses={view.checkingSome} />
          <WorkBoard scope={scope} pending={<WorkBoardSkeleton />} />
        </>
      );
  }
}

export function WorkScreen({
  view,
  scope,
  tools = null,
  passLine = null
}: {
  readonly view: WorkView;
  /** 개인 캐시 key의 계정·워크스페이스다. 세션을 못 읽었으면 null이다. */
  readonly scope: PrivateWorkspaceScope | null;
  /** 운영자 업체 막대다. */
  readonly tools?: ReactNode;
  /** 이용권이 없을 때 목록 위에 두는 한 줄이다(#1150). 값 칸이 가려진 까닭을 말한다. */
  readonly passLine?: ReactNode;
}) {
  return (
    <WorkFrame
      tools={tools}
      line={view.kind === 'browse' ? <BrowseLineText line={view.line} /> : null}
    >
      <StateBody view={view} scope={scope} passLine={passLine} />
    </WorkFrame>
  );
}
