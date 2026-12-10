/**
 * @module 책임: 넣을 공고의 화면 상태(목록·사업장 없음·사업장 지역 모름·둘러볼 업체 없음·권한 없음·조회 실패)를 하나씩 그린다. 목록이면
 * 지역을 아직 모르는 사업장을 그 위에 한 줄로 말한다.
 * 상태마다 사용자가 할 일이 다르므로 같은 빈 화면으로 합치지 않는다. 운영자 업체 막대는 어느 상태에서나 제목 줄에 둔다 — 업체를
 * 잘못 골라 빈 상태가 나와도 다른 업체로 바로 옮겨야 한다.
 */
import { customerStateCopy } from '@eatbid/state-words';
import type { ReactNode } from 'react';

import { ForbiddenNotice } from '@/capabilities/account';
import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { WorkBoard } from '../_bid-values/components/work-board';
import type { WorkView } from '../load-work-page';
import { CheckingSomeNotice } from './checking-some-notice';
import { WorkFrame } from './work-frame';

function Notice({ title, action }: { readonly title: string; readonly action?: ReactNode }) {
  return <EmptyState title={title} action={action} />;
}

/**
 * 지난 투찰도 운영자가 정한 지역도 없어 넣을 지역을 모르는 사업장이다. 운영자가 지역을 정할 때까지 공고를 추측해 펼치지 않는다. 번호가
 * eaT 명단에 한 번도 없는 처음 들어오는 업체도 같다 — `번호 다시 넣기`로 막지 않는다(#502 결정 4).
 */
function BusinessCheckingNotice() {
  const copy = customerStateCopy('business.checking');
  return <EmptyState title={copy.title} description={copy.detail[0]} />;
}

export function WorkScreen({
  view,
  tools = null,
  line = null,
  checkingSome = []
}: {
  readonly view: WorkView;
  /** 목록이 그려질 때 넣을 지역을 모르는 사업장 이름이다. */
  readonly checkingSome?: readonly string[];
  /** 운영자 업체 막대다. */
  readonly tools?: ReactNode;
  /** 둘러보는 업체 한 줄이다. */
  readonly line?: ReactNode;
}) {
  if (view.kind === 'forbidden')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <ForbiddenNotice />
      </WorkFrame>
    );
  if (view.kind === 'failed')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <ReadFailure subject='넣을 공고' />
      </WorkFrame>
    );
  if (view.kind === 'firm-not-found')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <Notice title='그런 업체를 찾지 못했어요. 업체 검색에서 다시 고르세요.' />
      </WorkFrame>
    );
  if (view.kind === 'business-checking')
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <BusinessCheckingNotice />
      </WorkFrame>
    );
  if (view.kind === 'no-business') {
    return (
      <WorkFrame stamp={null} tools={tools} line={line}>
        <NoBusinessNotice />
      </WorkFrame>
    );
  }
  return (
    <WorkFrame stamp={`${view.asOfText} 기준`} tools={tools} line={line}>
      <CheckingSomeNotice businesses={checkingSome} />
      <WorkBoard board={view} />
    </WorkFrame>
  );
}
